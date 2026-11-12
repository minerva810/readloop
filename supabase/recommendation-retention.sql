-- Apply after ai-mutations.sql and delete-book.sql.
alter table public.profiles add column recommendation_prompt_job uuid;

do $migration$
declare definition text;
begin
  definition:=pg_get_functiondef('public.readloop_mutate_legacy(uuid,text,jsonb)'::regprocedure);
  if strpos(definition,'delete from public.recommendations where user_id=p_user;')=0 then
    raise exception 'Unexpected legacy recommendation policy';
  end if;
  definition:=replace(definition,'delete from public.recommendations where user_id=p_user;',
    '-- Saved recommendations are preserved; explicit erasure is handled by readloop_reset_ai.');
  definition:=replace(definition,$s$to_jsonb(p)-'user_id'-'revision'$s$, $s$to_jsonb(p)-'user_id'-'revision'-'recommendation_prompt_job'$s$);
  execute definition;

  definition:=pg_get_functiondef('public.readloop_finish_job(uuid,uuid,jsonb,text)'::regprocedure);
  if strpos(definition,'delete from public.recommendations where user_id=j.user_id;')=0 then
    raise exception 'Unexpected analysis recommendation policy';
  end if;
  definition:=replace(definition,'delete from public.recommendations where user_id=j.user_id;',
    'update public.profiles set recommendation_prompt_job=case when exists(select 1 from public.recommendations saved where saved.user_id=j.user_id and jsonb_array_length(saved.items)>0) then j.id else null end where user_id=j.user_id;');
  definition:=replace(definition,'on conflict(user_id) do update set items=excluded.items,created_at=now();',
    'on conflict(user_id) do update set items=excluded.items,created_at=now(); update public.profiles set recommendation_prompt_job=null where user_id=j.user_id;');
  execute definition;

  definition:=pg_get_functiondef('public.readloop_reset_ai(uuid)'::regprocedure);
  definition:=replace(definition,'delete from public.recommendations where user_id=p_user;',
    'delete from public.recommendations where user_id=p_user; update public.profiles set recommendation_prompt_job=null where user_id=p_user;');
  execute definition;
end $migration$;

create or replace function public.readloop_mutate(p_user uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb; consent boolean; pending_job uuid; decision text;
begin
  select ai_consent,recommendation_prompt_job into consent,pending_job from public.profiles where user_id=p_user for update;
  if p_action='review-recommendations' then
    decision:=p_payload->>'decision';
    if decision is null or decision not in ('keep','reset') then raise exception '추천 유지 또는 초기화를 선택해 주세요.'; end if;
    if pending_job is null or pending_job is distinct from (p_payload->>'analysis_job_id')::uuid then
      raise exception '취향 정보가 변경되었어요. 화면을 새로고침해 주세요.';
    end if;
    if not exists(select 1 from public.ai_jobs where id=pending_job and user_id=p_user and kind='analysis' and status='succeeded') then
      raise exception '완료된 취향 분석을 찾을 수 없어요.';
    end if;
    if decision='reset' then
      delete from public.recommendations where user_id=p_user;
      update public.profiles set revision=revision+1 where user_id=p_user;
      update public.ai_jobs set status='cancelled',lease=null,finished_at=now()
        where user_id=p_user and kind='recommendation' and status in ('queued','running');
    end if;
    update public.profiles set recommendation_prompt_job=null where user_id=p_user;
    return jsonb_build_object('decision',decision);
  end if;
  if p_action in ('delete-reflection','clear-data') or (p_action='profile' and consent and p_payload->>'ai_consent'='false') then
    perform public.readloop_reset_ai(p_user);
  end if;
  if p_action in ('claim-analysis','finish-analysis','fail-analysis','save-recommendations') then
    raise exception '새 분석·추천 연결을 사용해 주세요.';
  end if;
  result:=public.readloop_mutate_legacy(p_user,p_action,p_payload);
  if p_action='snapshot' then
    result:=result||jsonb_build_object(
      'ai_jobs',coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc) from
        (select id,kind,status,error,output,created_at,finished_at from public.ai_jobs where user_id=p_user order by created_at desc limit 20) t),'[]'),
      'ai_profile',(select profile from public.ai_profiles where user_id=p_user),
      'recommendation_prompt_job',(select recommendation_prompt_job from public.profiles where user_id=p_user));
  end if;
  return result;
end $$;
revoke all on function public.readloop_mutate(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.readloop_mutate(uuid,text,jsonb) to service_role;
