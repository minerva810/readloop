-- Bootstrap for a NEW ReadLoop project. Apply once in the Supabase SQL editor.
-- No existing project is changed by merely downloading this source tree.
begin;
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '' check(length(name)<=30),
  age_range text not null default '', gender text not null default '',
  favorite_genres text[] not null default '{}', ai_consent boolean not null default false,
  revision bigint not null default 0
);
create table public.catalog (
  isbn text primary key, book jsonb not null,
  constraint catalog_book check(jsonb_typeof(book)='object' and book->>'isbn'=isbn)
);
create table public.library (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  book jsonb not null, status text not null default 'want' check(status in ('want','reading','completed')),
  current_page integer not null default 0 check(current_page>=0), total_pages integer check(total_pages between 1 and 100000),
  unique(user_id,id)
);
create unique index library_isbn_user on public.library(user_id, (book->>'isbn'));
create table public.reflections (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  user_book_id uuid not null, day date not null, body text not null check(length(trim(body)) between 10 and 5000),
  rating integer not null check(rating between 1 and 5), start_page integer not null check(start_page>=0),
  end_page integer not null check(end_page>=start_page and end_page<=100000),
  status text not null default 'pending' check(status in ('pending','processing','completed','failed')),
  analysis jsonb, error text, version integer not null default 1,
  claim uuid, processing_at timestamptz,
  foreign key(user_id,user_book_id) references public.library(user_id,id) on delete cascade
);
create index reflections_user_day on public.reflections(user_id,day desc);
create index reflections_book on public.reflections(user_book_id);
create table public.recommendations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  items jsonb not null default '[]', created_at timestamptz not null default now()
);
create table public.request_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket text not null, window_start timestamptz not null, requests integer not null,
  primary key(user_id,bucket,window_start)
);
alter table public.profiles enable row level security;
alter table public.catalog enable row level security;
alter table public.library enable row level security;
alter table public.reflections enable row level security;
alter table public.recommendations enable row level security;
alter table public.request_limits enable row level security;
revoke all on public.profiles,public.catalog,public.library,public.reflections,public.recommendations,public.request_limits from anon,authenticated;
grant select on public.profiles,public.library,public.reflections,public.recommendations to authenticated;
grant all on public.profiles,public.catalog,public.library,public.reflections,public.recommendations,public.request_limits to service_role;
create policy own_profile on public.profiles for select to authenticated using((select auth.uid())=user_id);
create policy own_library on public.library for select to authenticated using((select auth.uid())=user_id);
create policy own_reflections on public.reflections for select to authenticated using((select auth.uid())=user_id);
create policy own_recommendations on public.recommendations for select to authenticated using((select auth.uid())=user_id);

-- All mutations require a verified server actor. SECURITY INVOKER + service-only
-- EXECUTE prevents a mobile client from impersonating p_user or forging AI results.
create function public.readloop_mutate(p_user uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  p public.profiles; b public.library; r public.reflections;
  v_id uuid; v_total integer; v_count integer; v_day date; v_window timestamptz;
begin
  insert into public.profiles(user_id) values(p_user) on conflict do nothing;
  select * into p from public.profiles where user_id=p_user for update;
  if p_action='snapshot' then
    return jsonb_build_object('profile',to_jsonb(p)-'user_id'-'revision','revision',p.revision,
      'library',coalesce((select jsonb_agg(to_jsonb(l)-'user_id' order by l.id) from public.library l where user_id=p_user),'[]'::jsonb),
      'reflections',coalesce((select jsonb_agg(to_jsonb(t)-'user_id'-'claim'-'processing_at' order by day desc,id) from public.reflections t where user_id=p_user),'[]'::jsonb),
      'recommendations',coalesce((select items from public.recommendations where user_id=p_user),'[]'::jsonb));
  elsif p_action='rate-limit' then
    v_window:=date_trunc('hour',now());
    delete from public.request_limits where user_id=p_user and window_start<now()-interval '1 day';
    insert into public.request_limits values(p_user,p_payload->>'bucket',v_window,1)
      on conflict(user_id,bucket,window_start) do update set requests=public.request_limits.requests+1 returning requests into v_count;
    if v_count>(p_payload->>'limit')::integer then raise exception '요청이 많아요. 잠시 후 다시 시도해 주세요.'; end if;
    return 'true';
  elsif p_action='profile' then
    update public.profiles set name=p_payload->>'name',age_range=p_payload->>'age_range',gender=p_payload->>'gender',
      favorite_genres=array(select jsonb_array_elements_text(p_payload->'favorite_genres')),ai_consent=(p_payload->>'ai_consent')::boolean where user_id=p_user;
  elsif p_action='add-book' then
    select * into b from public.library where user_id=p_user and book->>'isbn'=p_payload->'book'->>'isbn';
    if found then return to_jsonb(b)-'user_id'; end if;
    insert into public.library(user_id,book,total_pages) values(p_user,p_payload->'book',nullif(p_payload->'book'->>'pages','')::integer) returning * into b;
    update public.profiles set revision=revision+1 where user_id=p_user;
    delete from public.recommendations where user_id=p_user;
    return to_jsonb(b)-'user_id';
  elsif p_action='save-reflection' then
    select * into b from public.library where id=(p_payload->>'user_book_id')::uuid and user_id=p_user;
    if not found then raise exception '책을 찾을 수 없어요.'; end if;
    v_total:=nullif(p_payload->>'total_pages','')::integer;
    if v_total is not null and (v_total<1 or v_total>100000) then raise exception '전체 페이지 수를 확인해 주세요.'; end if;
    if v_total is not null and ((p_payload->>'end_page')::integer>v_total or exists(select 1 from public.reflections where user_book_id=b.id and user_id=p_user and end_page>v_total and id is distinct from nullif(p_payload->>'id','')::uuid)) then raise exception '전체 페이지 수가 기존 기록보다 작아요.'; end if;
    v_day:=(p_payload->>'day')::date;
    if v_day>(now() at time zone 'Asia/Seoul')::date then raise exception '미래 날짜는 입력할 수 없어요.'; end if;
    if nullif(p_payload->>'id','') is not null then
      select * into r from public.reflections where id=(p_payload->>'id')::uuid and user_id=p_user and user_book_id=b.id;
      if not found then raise exception '기록을 찾을 수 없어요.'; end if;
      if r.status in ('processing','completed') then raise exception '분석이 시작된 기록은 수정할 수 없어요.'; end if;
      update public.reflections set day=v_day,body=trim(p_payload->>'body'),rating=(p_payload->>'rating')::integer,
        start_page=(p_payload->>'start_page')::integer,end_page=(p_payload->>'end_page')::integer,status='pending',analysis=null,error=null,version=version+1
        where id=r.id returning * into r;
    else
      insert into public.reflections(user_id,user_book_id,day,body,rating,start_page,end_page) values
        (p_user,b.id,v_day,trim(p_payload->>'body'),(p_payload->>'rating')::integer,(p_payload->>'start_page')::integer,(p_payload->>'end_page')::integer) returning * into r;
    end if;
    update public.library set total_pages=v_total,current_page=(select max(end_page) from public.reflections where user_book_id=b.id and user_id=p_user) where id=b.id;
    update public.library set status=case when total_pages is not null and current_page>=total_pages then 'completed' else 'reading' end,
      book=case when p_payload->>'genre' is not null then jsonb_set(book,'{genre}',p_payload->'genre') else book end where id=b.id;
    update public.profiles set revision=revision+1 where user_id=p_user;
    delete from public.recommendations where user_id=p_user;
    return to_jsonb(r)-'user_id'-'claim'-'processing_at';
  elsif p_action='delete-reflection' then
    delete from public.reflections where id=(p_payload->>'id')::uuid and user_id=p_user returning * into r;
    if not found then raise exception '기록을 찾을 수 없어요.'; end if;
    update public.library set current_page=coalesce((select max(end_page) from public.reflections where user_book_id=r.user_book_id and user_id=p_user),0) where id=r.user_book_id;
    update public.library set status=case when current_page=0 then 'want' when total_pages is not null and current_page>=total_pages then 'completed' else 'reading' end where id=r.user_book_id;
  elsif p_action='claim-analysis' then
    if not p.ai_consent then raise exception '프로필에서 AI 이용에 동의해 주세요.'; end if;
    select * into r from public.reflections where id=(p_payload->>'id')::uuid and user_id=p_user;
    if not found then raise exception '기록을 찾을 수 없어요.'; end if;
    if r.status='completed' then return to_jsonb(r); end if;
    if r.status='processing' and r.processing_at>now()-interval '2 minutes' then raise exception '아직 분석 중이에요. 잠시 후 새로고침해 주세요.'; end if;
    update public.reflections set status='processing',error=null,claim=gen_random_uuid(),processing_at=now() where id=r.id returning * into r;
    return to_jsonb(r);
  elsif p_action in ('finish-analysis','fail-analysis') then
    update public.reflections set status=case when p_action='finish-analysis' then 'completed' else 'failed' end,
      analysis=case when p_action='finish-analysis' then p_payload->'analysis' else null end,
      error=case when p_action='fail-analysis' then '분석 실패: 다시 시도해 주세요.' else null end,claim=null,processing_at=null
      where user_id=p_user and id=(p_payload->>'id')::uuid and claim=(p_payload->>'claim')::uuid and status='processing'
      and (p_action='fail-analysis' or p.ai_consent) returning * into r;
    if not found then raise exception '기록 또는 분석 상태가 변경되었어요. 새로고침해 주세요.'; end if;
  elsif p_action='save-recommendations' then
    if p.revision<>(p_payload->>'revision')::bigint or not p.ai_consent then raise exception '독서 정보가 변경됐어요. 추천을 다시 요청해 주세요.'; end if;
    insert into public.recommendations(user_id,items) values(p_user,p_payload->'items') on conflict(user_id) do update set items=excluded.items,created_at=now();
    return p_payload->'items';
  elsif p_action='clear-data' then
    delete from public.library where user_id=p_user;
    update public.profiles set name='',age_range='',gender='',favorite_genres='{}',ai_consent=false where user_id=p_user;
  else raise exception '지원하지 않는 작업입니다.';
  end if;
  update public.profiles set revision=revision+1 where user_id=p_user;
  delete from public.recommendations where user_id=p_user;
  return 'true';
end $$;
revoke all on function public.readloop_mutate(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.readloop_mutate(uuid,text,jsonb) to service_role;

-- Optional, anonymous aggregate signal. Sparse cohorts never contribute.
create function public.readloop_cohort(p_user uuid) returns table(isbn text,score bigint)
language sql security invoker set search_path='' as $$
  select l.book->>'isbn',count(distinct r.user_id)
  from public.reflections r join public.library l on l.id=r.user_book_id
  join public.profiles others on others.user_id=r.user_id
  join public.profiles me on me.user_id=p_user
  where r.rating>=4 and r.user_id<>p_user
    and (me.age_range<>'' or me.gender<>'')
    and (me.age_range='' or me.age_range=others.age_range)
    and (me.gender='' or me.gender=others.gender)
  group by l.book->>'isbn' having count(distinct r.user_id)>=5;
$$;
revoke all on function public.readloop_cohort(uuid) from public,anon,authenticated;
grant execute on function public.readloop_cohort(uuid) to service_role;
commit;
