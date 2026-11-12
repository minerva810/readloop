-- Apply after ai-mutations.sql. Called only by the authenticated Edge Function.
create or replace function public.readloop_delete_book(p_user uuid, p_book uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare removed_records integer;
begin
  -- Serialize against model completion and all other owner mutations.
  perform 1 from public.profiles where user_id=p_user for update;
  if not exists(select 1 from public.library where user_id=p_user and id=p_book) then
    raise exception '책을 찾을 수 없어요. 서재를 새로고침해 주세요.';
  end if;
  select count(*) into removed_records from public.reflections where user_id=p_user and user_book_id=p_book;
  perform public.readloop_reset_ai(p_user);
  -- Historical runs also contain original review text, so erase derived history.
  delete from public.model_runs where user_id=p_user;
  update public.reflections set status='pending',analysis=null,error=null,claim=null,processing_at=null
    where user_id=p_user;
  delete from public.library where user_id=p_user and id=p_book;
  update public.profiles set revision=revision+1 where user_id=p_user;
  return jsonb_build_object('deleted',true,'deleted_reflections',removed_records);
end $$;
revoke all on function public.readloop_delete_book(uuid,uuid) from public,anon,authenticated;
grant execute on function public.readloop_delete_book(uuid,uuid) to service_role;
