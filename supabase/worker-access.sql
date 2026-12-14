-- A revocable worker credential with only claim/finish access, not a service-role key.
begin;
create table public.ai_worker_credentials (
  token_hash text primary key check(length(token_hash)=64),
  label text not null, enabled boolean not null default true,
  expires_at timestamptz not null default now()+interval '90 days',
  created_at timestamptz not null default now(), last_seen_at timestamptz
);
alter table public.ai_worker_credentials enable row level security;
revoke all on public.ai_worker_credentials from public,anon,authenticated;
grant all on public.ai_worker_credentials to service_role;
create function public.readloop_worker(p_token text,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if p_token is null or length(p_token)<40 or length(p_token)>200 then raise exception 'Invalid worker credential'; end if;
  update public.ai_worker_credentials set last_seen_at=now()
    where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and enabled and expires_at>now();
  if not found then raise exception 'Invalid worker credential'; end if;
  if p_action='ping' then return jsonb_build_object('connected',true);
  elsif p_action='claim' then return public.readloop_claim_job(array(select jsonb_array_elements_text(p_payload->'p_kinds')));
  elsif p_action='finish' then return public.readloop_finish_job((p_payload->>'p_id')::uuid,(p_payload->>'p_lease')::uuid,p_payload->'p_output',p_payload->>'p_error');
  else raise exception 'Unknown worker action'; end if;
end $$;
revoke all on function public.readloop_worker(text,text,jsonb) from public;
grant execute on function public.readloop_worker(text,text,jsonb) to anon,authenticated,service_role;
commit;
