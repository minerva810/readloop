-- Apply after schema.sql. The deployed migration is add_model_contract_bridge.
begin;
create table public.model_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check(status in ('processing','completed','failed')),
  mode text not null default 'mock' check(mode='mock'),
  input jsonb not null, output jsonb, error text,
  created_at timestamptz not null default now(), finished_at timestamptz
);
create index model_runs_user_created on public.model_runs(user_id,created_at desc);
alter table public.model_runs enable row level security;
revoke all on public.model_runs from public,anon,authenticated;
grant select on public.model_runs to authenticated;
grant all on public.model_runs to service_role;
create policy own_model_runs on public.model_runs for select to authenticated using((select auth.uid())=user_id);

create function public.readloop_model(p_user uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$
declare p public.profiles; run public.model_runs; ids uuid[]; reviews jsonb; result jsonb; n integer;
begin
  select * into p from public.profiles where user_id=p_user for update;
  if not found then raise exception '프로필을 먼저 불러와 주세요.'; end if;
  if p_action='prepare' then
    if not p.ai_consent then raise exception '분석 화면에서 이용 동의를 확인해 주세요.'; end if;
    -- Reclaim interrupted attempts, while the profile lock serializes all mutations.
    update public.reflections set status='failed',claim=null,processing_at=null,error='분석이 중단됐어요. 다시 시도해 주세요.'
      where user_id=p_user and status='processing' and processing_at<now()-interval '2 minutes';
    update public.model_runs set status='failed',error='요청 처리 시간 초과',finished_at=now()
      where user_id=p_user and status='processing' and created_at<now()-interval '2 minutes';
    select array_agg(t.id order by t.day,t.id) into ids from (
      select id,day from public.reflections where user_id=p_user and status in ('pending','failed') order by day,id limit 7
    ) t;
    if coalesce(cardinality(ids),0)<>7 then raise exception '아직 분석하지 않은 기록 7개가 필요합니다.'; end if;
    if exists(select 1 from public.reflections where id=any(ids) and end_page<1) then raise exception '읽은 끝 페이지가 0인 기록을 1 이상으로 수정해 주세요.'; end if;
    select jsonb_agg(jsonb_build_object('review_id',r.id,'user_id',p_user,'book_id',l.book->>'isbn',
      'title',l.book->>'title','author',l.book->>'author','page_range',jsonb_build_object('start',greatest(1,r.start_page),'end',r.end_page),
      'date',r.day,'rating',r.rating,'review',trim(r.body)) order by r.day,r.id)
      into reviews from public.reflections r join public.library l on l.id=r.user_book_id and l.user_id=p_user where r.user_id=p_user and r.id=any(ids);
    insert into public.model_runs(user_id,status,input) values(p_user,'processing','{}') returning * into run;
    update public.model_runs set input=jsonb_build_object('user_id',p_user,'window_id',run.id,'reviews',reviews) where id=run.id returning * into run;
    update public.reflections set status='processing',claim=run.id,processing_at=now(),error=null where user_id=p_user and id=any(ids);
    return to_jsonb(run)-'user_id';
  elsif p_action='finish' then
    select * into run from public.model_runs where id=(p_payload->>'id')::uuid and user_id=p_user and status='processing';
    if not found or not p.ai_consent then raise exception '분석 요청 상태가 변경됐어요. 다시 시도해 주세요.'; end if;
    result:=p_payload->'output';
    if result->>'user_id' is distinct from p_user::text or result->>'window_id' is distinct from run.id::text
      or jsonb_array_length(result->'review_analyses') is distinct from 7 then raise exception '분석 결과 ID 또는 개수가 다릅니다.'; end if;
    select count(distinct x->>'review_id') into n from jsonb_array_elements(result->'review_analyses') x
      join public.reflections r on r.id=(x->>'review_id')::uuid and r.user_id=p_user and r.claim=run.id and r.status='processing';
    if n<>7 then raise exception '분석 중 기록이 변경됐어요. 다시 시도해 주세요.'; end if;
    update public.reflections r set status='completed',claim=null,processing_at=null,error=null,
      analysis=jsonb_build_object('summary','모의 결과: 실제 모델 분석은 실행하지 않았습니다.','preferred_genres','[]'::jsonb,
        'evidence','GitHub 모델의 입력·출력 연결을 검증한 결과입니다.','demo',true,'model_result',x,'window_id',run.id)
      from jsonb_array_elements(result->'review_analyses') x where r.id=(x->>'review_id')::uuid and r.user_id=p_user;
    update public.model_runs set status='completed',output=result,finished_at=now() where id=run.id returning * into run;
    update public.profiles set revision=revision+1 where user_id=p_user;
    delete from public.recommendations where user_id=p_user;
    return to_jsonb(run)-'user_id';
  elsif p_action='fail' then
    update public.reflections set status='failed',claim=null,processing_at=null,error='분석 실패: 다시 시도해 주세요.' where user_id=p_user and claim=(p_payload->>'id')::uuid;
    update public.model_runs set status='failed',error='입출력 처리 실패',finished_at=now() where user_id=p_user and id=(p_payload->>'id')::uuid and status='processing';
    return 'true';
  else raise exception '지원하지 않는 분석 작업입니다.';
  end if;
end $$;
revoke all on function public.readloop_model(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.readloop_model(uuid,text,jsonb) to service_role;

-- Explicit service-only erasure is installed by model-erasure.sql; Auth user
-- deletion relies on the model_runs.user_id foreign key cascade.
commit;
