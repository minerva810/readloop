-- Resets ReadLoop user data. Auth, catalog, worker credentials and schema are preserved.
-- Run only after reviewing the scope and confirming deletion of existing app records.
begin;
set local lock_timeout = '5s';

truncate table
  public.ai_jobs,
  public.ai_profiles,
  public.model_runs,
  public.recommendations,
  public.reflections,
  public.library,
  public.profiles,
  public.request_limits;

commit;
