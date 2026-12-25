-- Additive only. Safe to run more than once.
create table if not exists public.idempotency_keys (
  key text primary key,
  body_hash text not null,
  status int,
  response text,
  created_at timestamptz not null default now()
);
create index if not exists idempotency_keys_created on public.idempotency_keys (created_at);
alter table public.idempotency_keys enable row level security;
revoke all on public.idempotency_keys from anon, authenticated;
