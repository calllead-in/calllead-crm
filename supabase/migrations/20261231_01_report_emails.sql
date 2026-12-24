-- Emailed report schedules. Safe to run more than once.
create table if not exists public.report_schedules (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly')),
  time_ist text not null,
  recipients text[] not null,
  active boolean not null default true,
  last_sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create index if not exists idx_report_schedules_tenant on public.report_schedules (tenant_id);
-- No policies: only the server (service key) can read or write.
alter table public.report_schedules enable row level security;
