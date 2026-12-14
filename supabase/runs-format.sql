begin;
alter table public.model_runs drop constraint model_runs_status_check;
alter table public.model_runs add constraint model_runs_status_check check(status in ('processing','completed','partial','failed'));
create or replace function public.readloop_model(p_user uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$
declare p public.profiles; run public.model_runs; ids uuid[]; reviews jsonb; result jsonb; n integer; successes integer;
begin
  select * into p from public.profiles where user_id=p_user for update;
  if not found then raise exception '프로필을 먼저 불러와 주세요.'; end if;
  if p_action='prepare' then
    if not p.ai_consent then raise exception '분석 화면에서 이용 동의를 확인해 주세요.'; end if;
    -- Reclaim interrupted attempts, while the profile lock serializes all mutations.
    update public.reflections set status=case when analysis is not null then 'completed' else 'failed' end,claim=null,processing_at=null,error=case when analysis is null then '분석이 중단됐어요. 다시 시도해 주세요.' else null end
      where user_id=p_user and status='processing' and processing_at<now()-interval '2 minutes';
    update public.model_runs set status='failed',error='요청 처리 시간 초과',finished_at=now()
      where user_id=p_user and status='processing' and created_at<now()-interval '2 minutes';
    if nullif(p_payload->>'retry_id','') is not null then
      select * into run from public.model_runs where user_id=p_user and id=(p_payload->>'retry_id')::uuid and status in ('partial','failed');
      if not found then raise exception '다시 처리할 실행을 찾을 수 없어요.'; end if;
      select array_agg((x->>'review_id')::uuid) into ids from jsonb_array_elements(run.input->'reviews') x;
      select count(*) into n from jsonb_array_elements(run.input->'reviews') x join public.reflections r on r.id=(x->>'review_id')::uuid and r.user_id=p_user
        where r.status<>'processing' and trim(r.body)=x->>'review' and r.day::text=x->>'date' and r.rating=(x->>'rating')::numeric
        and greatest(1,r.start_page)=(x->'page_range'->>'start')::integer and r.end_page=(x->'page_range'->>'end')::integer
        and (r.status<>'completed' or r.analysis->>'window_id'=run.id::text);
      if n<>7 then raise exception '원본이 변경되거나 다른 묶음에서 처리됐어요. 새 기록 묶음으로 분석해 주세요.'; end if;
      update public.model_runs set status='processing',error=null,created_at=now(),finished_at=null where id=run.id returning * into run;
      update public.reflections set status='processing',claim=run.id,processing_at=now(),error=null where user_id=p_user and id=any(ids);
      return to_jsonb(run)-'user_id';
    end if;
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
      or jsonb_array_length(result->'review_results') is distinct from 7 or result->'metadata'->>'format_version' is distinct from '2'
      or result->>'status' not in ('ok','error') or result->>'profile_status' not in ('ok','error','skipped') then raise exception 'runs 실행 결과 형식 오류'; end if;
    select count(distinct x->>'review_id') into n from jsonb_array_elements(result->'review_results') x
      join public.reflections r on r.id=(x->>'review_id')::uuid and r.user_id=p_user and r.claim=run.id and r.status='processing'
      where (x->>'status'='ok' and x->'analysis'->>'review_id'=x->>'review_id') or (x->>'status'='error' and jsonb_typeof(x->'error')='object');
    if n<>7 then raise exception '분석 중 기록 또는 결과 상태가 변경됐어요.'; end if;
    select count(*) into successes from jsonb_array_elements(result->'review_results') x where x->>'status'='ok';
    if (successes<7 and result->>'profile_status'<>'skipped') or
      result->>'status' is distinct from (case when successes<7 or result->>'profile_status'='error' then 'error' else 'ok' end) or
      (result->>'profile_status'='ok' and jsonb_typeof(result->'output') is distinct from 'object') or
      (result->>'profile_status'<>'ok' and result ? 'output') then raise exception '집계 및 개별 상태가 일치하지 않습니다.'; end if;
    update public.reflections r set status=case when x->>'status'='ok' then 'completed' else 'failed' end,claim=null,processing_at=null,
      error=case when x->>'status'='error' then x->'error'->>'message' else null end,
      analysis=case when x->>'status'='ok' then jsonb_build_object('summary','모의 결과: 실제 모델 분석은 실행하지 않았습니다.','preferred_genres','[]'::jsonb,
        'evidence','GitHub runs 형식의 개별 분석 결과입니다.','demo',true,'model_result',x->'analysis','window_id',run.id) else null end
      from jsonb_array_elements(result->'review_results') x where r.id=(x->>'review_id')::uuid and r.user_id=p_user;
    update public.model_runs set status=case when result->>'status'='ok' then 'completed' when successes>0 then 'partial' else 'failed' end,
      output=result,error=case when result->>'status'='error' then coalesce(result->'profile_error'->>'message','일부 또는 전체 기록 분석 실패') else null end,finished_at=now()
      where id=run.id returning * into run;
    update public.profiles set revision=revision+1 where user_id=p_user;
    delete from public.recommendations where user_id=p_user;
    return to_jsonb(run)-'user_id';
  elsif p_action='fail' then
    update public.reflections set status=case when analysis is not null then 'completed' else 'failed' end,claim=null,processing_at=null,
      error=case when analysis is null then '분석 실패: 다시 시도해 주세요.' else null end where user_id=p_user and claim=(p_payload->>'id')::uuid;
    update public.model_runs set status='failed',error='입출력 처리 실패',finished_at=now() where user_id=p_user and id=(p_payload->>'id')::uuid and status='processing';
    return 'true';
  else raise exception '지원하지 않는 분석 작업입니다.';
  end if;
end $$;
revoke all on function public.readloop_model(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.readloop_model(uuid,text,jsonb) to service_role;


commit;
