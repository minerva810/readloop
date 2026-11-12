begin;
alter function public.readloop_mutate(uuid,text,jsonb) rename to readloop_mutate_legacy;
create function public.readloop_mutate(p_user uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb; consent boolean;
begin
  -- Use the same owner lock as all job completions before touching derived data.
  select ai_consent into consent from public.profiles where user_id=p_user for update;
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
      'ai_profile',(select profile from public.ai_profiles where user_id=p_user));
  end if;
  return result;
end $$;
revoke all on function public.readloop_mutate(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.readloop_mutate(uuid,text,jsonb) to service_role;
-- Disable the old live mock bridge. Demo fixtures remain local to Expo.
revoke execute on function public.readloop_model(uuid,text,jsonb) from service_role;
commit;
