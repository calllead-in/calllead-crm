-- CallLead rebrand, step 1: Super Admin can choose where the logo is shown.
-- Safe to run more than once. If you skip it, the logo simply shows everywhere (default).
alter table public.company_settings
  add column if not exists logo_places jsonb;

comment on column public.company_settings.logo_places is
  'Where the logo is shown, e.g. {"website":true,"app":true,"receipt":true}. NULL = show everywhere.';
