-- Metadata for files kept in Supabase Storage. File bytes never go into Postgres.
create table if not exists public.assets (
  id          uuid primary key default gen_random_uuid(),
  bucket      text not null,
  path        text not null,
  mime_type   text not null,
  size_bytes  bigint not null check (size_bytes >= 0),
  sha256      text not null,
  is_private  boolean not null default true,
  version     integer not null default 1,
  created_at  timestamptz not null default now(),
  unique (bucket, path, version)
);

-- Server only: RLS on with no policies, so only the service-role key can read or write.
alter table public.assets enable row level security;
revoke all on public.assets from anon, authenticated;
grant all on public.assets to service_role;
