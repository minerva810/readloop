-- Apply after runs-format.sql. Service-only job queue; original runs stay readable.
begin;
alter table public.catalog add column if not exists source_metadata jsonb not null default '{}';
create table public.ai_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  profile jsonb not null, batches jsonb not null default '[]', updated_at timestamptz not null default now()
);
create table public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check(kind in ('analysis','recommendation')),
  status text not null default 'queued' check(status in ('queued','running','succeeded','failed','cancelled')),
  input jsonb not null, output jsonb, error text, source_revision bigint not null,
  lease uuid, lease_until timestamptz,
  created_at timestamptz not null default now(), finished_at timestamptz
);
create unique index ai_jobs_one_active on public.ai_jobs(user_id,kind) where status in ('queued','running');
create index ai_jobs_queue on public.ai_jobs(created_at) where status='queued';
create index ai_jobs_owner on public.ai_jobs(user_id,created_at desc);
alter table public.ai_jobs enable row level security;
alter table public.ai_profiles enable row level security;
revoke all on public.ai_jobs,public.ai_profiles from anon,authenticated;
grant all on public.ai_jobs,public.ai_profiles to service_role;
grant select on public.ai_profiles to authenticated;
create policy own_ai_profile on public.ai_profiles for select to authenticated using ((select auth.uid())=user_id);

-- No auth.users access in a trigger: auth deletion can always cascade safely.
create function public.readloop_reset_ai(p_user uuid) returns void
language plpgsql security invoker set search_path='' as $$
begin
  delete from public.ai_jobs where user_id=p_user;
  delete from public.ai_profiles where user_id=p_user;
  update public.reflections set status='pending',analysis=null,error=null,claim=null,processing_at=null
    where user_id=p_user and (analysis ? 'api_result' or claim in (select id from public.ai_jobs where user_id=p_user) or status='processing');
  delete from public.recommendations where user_id=p_user;
end $$;

create function public.readloop_enqueue(p_user uuid,p_kind text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare p public.profiles; j public.ai_jobs; payload jsonb; reviews jsonb;
begin
  select * into p from public.profiles where user_id=p_user for update;
  if not found then raise exception '프로필을 먼저 저장해 주세요.'; end if;
  if p_kind not in ('analysis','recommendation') then raise exception '잘못된 작업입니다.'; end if;
  if p_kind='analysis' and not p.ai_consent then raise exception '독서 기록 분석 동의를 확인해 주세요.'; end if;
  -- A lost worker is not automatically re-run. Release its records for an explicit retry.
  update public.reflections set status='failed',claim=null,processing_at=null,error='분석 서버 연결이 중단되었습니다. 다시 요청해 주세요.'
    where user_id=p_user and claim in (select id from public.ai_jobs where user_id=p_user and status='running' and lease_until<now());
  update public.ai_jobs set status='failed',error='서버 연결이 중단되었습니다. 다시 요청해 주세요.',lease=null,finished_at=now()
    where user_id=p_user and status='running' and lease_until<now();
  select * into j from public.ai_jobs where user_id=p_user and kind=p_kind and status in ('queued','running');
  if found then return jsonb_build_object('id',j.id,'status',j.status); end if;
  if p_kind='analysis' then
    select jsonb_agg(jsonb_build_object('review_id',r.id,'book_id',l.book->>'isbn','review',r.body,'rating',r.rating) order by r.day,r.id)
      into reviews from (select * from public.reflections where user_id=p_user and status in ('pending','failed') order by day,id limit 7) r
      join public.library l on l.id=r.user_book_id and l.user_id=p_user;
    if coalesce(jsonb_array_length(reviews),0)<>7 then raise exception '새 독서 기록 7개가 필요합니다.'; end if;
    payload:=jsonb_build_object('user_id',p_user,'reviews',reviews,'existing_profile',
      (select profile from public.ai_profiles where user_id=p_user));
  else
    payload:=jsonb_build_object('user_id',p_user,'age_group',p.age_range,'preferred_genres',to_jsonb(p.favorite_genres),
      'use_analysis',p.ai_consent,
      'batches',case when p.ai_consent then coalesce((select batches from public.ai_profiles where user_id=p_user),'[]') else '[]'::jsonb end,
      'read_books',coalesce((select jsonb_agg(jsonb_build_object('isbn13',book->>'isbn','title',book->>'title')) from public.library where user_id=p_user),'[]'),
      'reading_genres',coalesce((select jsonb_agg(l.book->>'genre') from public.library l where user_id=p_user and status in ('reading','completed')),'[]'));
  end if;
  insert into public.ai_jobs(user_id,kind,input,source_revision) values(p_user,p_kind,payload,p.revision) returning * into j;
  if p_kind='analysis' then
    update public.reflections set status='processing',claim=j.id,processing_at=now(),error=null
      where user_id=p_user and id in (select (x->>'review_id')::uuid from jsonb_array_elements(reviews) x);
  end if;
  return jsonb_build_object('id',j.id,'status',j.status);
end $$;

create function public.readloop_claim_job(p_kinds text[] default array['analysis','recommendation']) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.ai_jobs;
begin
  select * into j from public.ai_jobs where status='queued' and kind=any(p_kinds) order by created_at for update skip locked limit 1;
  if not found then return null; end if;
  update public.ai_jobs set status='running',lease=gen_random_uuid(),lease_until=now()+interval '10 minutes' where id=j.id returning * into j;
  return to_jsonb(j);
end $$;

create function public.readloop_finish_job(p_id uuid,p_lease uuid,p_output jsonb default null,p_error text default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare j public.ai_jobs; p public.profiles; v_user uuid; x jsonb; source jsonb; items jsonb;
begin
  select user_id into v_user from public.ai_jobs where id=p_id;
  if not found then return jsonb_build_object('accepted',false); end if;
  -- Lock owner before job, matching enqueue and mutations.
  select * into p from public.profiles where user_id=v_user for update;
  select * into j from public.ai_jobs where id=p_id for update;
  if not found or j.status<>'running' or j.lease is distinct from p_lease or j.lease_until<now() then
    return jsonb_build_object('accepted',false);
  end if;
  if (j.kind='analysis' and not p.ai_consent) or (j.kind='recommendation' and p.revision<>j.source_revision) then
    p_error:='독서 정보가 변경되었습니다. 다시 요청해 주세요.';
  end if;
  if p_error is not null then
    update public.reflections set status='failed',error=left(p_error,500),claim=null,processing_at=null where user_id=j.user_id and claim=j.id;
    update public.ai_jobs set status='failed',error=left(p_error,500),lease=null,finished_at=now() where id=j.id;
    return jsonb_build_object('accepted',true,'status','failed');
  end if;
  if p_output is null then raise exception '출력이 없습니다.'; end if;
  if j.kind='analysis' then
    if p_output->>'user_id' is distinct from j.user_id::text or p_output->'profile'->>'user_id' is distinct from j.user_id::text
      or p_output->'metadata'->>'taxonomy_version' is distinct from '2'
      or jsonb_array_length(p_output->'review_analyses') is distinct from 7
      or nullif(p_output->'profile'->>'summary','') is null
      or jsonb_typeof(p_output->'batch_summary') is distinct from 'object' then raise exception '분석 출력 형식이 다릅니다.'; end if;
    if (select count(*) from public.reflections where user_id=j.user_id and claim=j.id and status='processing')<>7 then raise exception '기록이 변경되었습니다.'; end if;
    for x,source in select a.value,b.value from jsonb_array_elements(p_output->'review_analyses') with ordinality a
      join jsonb_array_elements(j.input->'reviews') with ordinality b on a.ordinality=b.ordinality loop
      if x->>'review_id' is distinct from source->>'review_id' or x->>'book_id' is distinct from source->>'book_id'
        or nullif(x->'analysis'->>'summary','') is null then raise exception '분석 대상이 다릅니다.'; end if;
      update public.reflections set status='completed',analysis=jsonb_build_object(
        'summary',x->'analysis'->>'summary','preferred_genres','[]'::jsonb,'evidence','독서 기록에 기반한 AI 참고 정보입니다.',
        'api_result',x->'analysis','window_id',j.id,'demo',false),error=null,claim=null,processing_at=null
        where id=(x->>'review_id')::uuid and user_id=j.user_id and claim=j.id;
    end loop;
    insert into public.ai_profiles(user_id,profile,batches) values(j.user_id,p_output->'profile',jsonb_build_array(p_output->'batch_summary'))
      on conflict(user_id) do update set profile=excluded.profile,batches=public.ai_profiles.batches||excluded.batches,updated_at=now();
    update public.profiles set revision=revision+1 where user_id=j.user_id;
    delete from public.recommendations where user_id=j.user_id;
  else
    if jsonb_typeof(p_output->'items') is distinct from 'array' or jsonb_array_length(p_output->'items')>9 then raise exception '추천 출력 형식이 다릅니다.'; end if;
    if exists(select 1 from jsonb_array_elements(p_output->'items') t where not exists(select 1 from public.catalog c where c.isbn=t->>'isbn')
      or exists(select 1 from public.library l where l.user_id=j.user_id and l.book->>'isbn'=t->>'isbn')
      or nullif(t->>'reason','') is null) then raise exception '추천 도서를 확인할 수 없습니다.'; end if;
    if (select count(distinct t->>'isbn') from jsonb_array_elements(p_output->'items') t)<>jsonb_array_length(p_output->'items') then raise exception '중복 추천입니다.'; end if;
    select coalesce(jsonb_agg(jsonb_build_object('book',c.book,'reason',t.value->>'reason','source',t.value->>'source') order by t.ordinality),'[]') into items
      from jsonb_array_elements(p_output->'items') with ordinality t join public.catalog c on c.isbn=t.value->>'isbn';
    insert into public.recommendations(user_id,items) values(j.user_id,items) on conflict(user_id) do update set items=excluded.items,created_at=now();
  end if;
  update public.ai_jobs set status='succeeded',output=p_output,error=null,lease=null,finished_at=now() where id=j.id;
  return jsonb_build_object('accepted',true,'status','succeeded');
end $$;

create function public.readloop_search_catalog(p_query text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(book),'[]') from (select book from public.catalog
    where strpos(lower(book->>'title'),lower(p_query))>0 or strpos(lower(book->>'author'),lower(p_query))>0 or isbn=p_query
    order by case when isbn=p_query then 0 else 1 end,book->>'title',isbn limit 30) t
$$;
revoke all on function public.readloop_reset_ai(uuid),public.readloop_enqueue(uuid,text),public.readloop_claim_job(text[]),public.readloop_finish_job(uuid,uuid,jsonb,text),public.readloop_search_catalog(text) from public,anon,authenticated;
grant execute on function public.readloop_reset_ai(uuid),public.readloop_enqueue(uuid,text),public.readloop_claim_job(text[]),public.readloop_finish_job(uuid,uuid,jsonb,text),public.readloop_search_catalog(text) to service_role;
commit;
