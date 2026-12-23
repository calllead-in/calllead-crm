-- Admin-set "Inactive" status, and website policy acceptance. Safe to run more than once.
alter table public.user_security add column if not exists inactive_at timestamptz;

alter table public.consent_records add column if not exists visitor_id text;
alter table public.consent_records add column if not exists page text;
alter table public.consent_records add column if not exists ip text;
alter table public.consent_records add column if not exists user_agent text;
create index if not exists consent_records_visitor on public.consent_records (visitor_id);

notify pgrst, 'reload schema';
