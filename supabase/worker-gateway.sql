begin;
alter function public.readloop_worker(text,text,jsonb) security invoker;
revoke execute on function public.readloop_worker(text,text,jsonb) from anon,authenticated;
grant execute on function public.readloop_worker(text,text,jsonb) to service_role;
commit;
