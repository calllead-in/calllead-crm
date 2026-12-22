-- Browser (anon/authenticated) may read but not write these tables. The server's service role is unaffected.
revoke insert, update, delete, truncate on table
  public.profiles, public.tenants, public.projects, public.leads, public.call_logs,
  public.dispositions, public.follow_ups, public.project_fields
from anon, authenticated;
