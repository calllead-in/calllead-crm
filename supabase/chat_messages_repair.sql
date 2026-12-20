-- Run once in the Supabase SQL editor. Safe to run again.
-- Makes the website chat message table accept the messages the chat now saves.
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid,
  conversation_id uuid not null,
  sender_type text not null default 'system',
  sender_id uuid,
  body text not null default '',
  created_at timestamptz not null default now()
);

alter table public.chat_messages add column if not exists tenant_id uuid;
alter table public.chat_messages add column if not exists conversation_id uuid;
alter table public.chat_messages add column if not exists sender_type text default 'system';
alter table public.chat_messages add column if not exists sender_id uuid;
alter table public.chat_messages add column if not exists body text default '';
alter table public.chat_messages add column if not exists created_at timestamptz default now();

do $$
declare r record;
begin
  -- any other column that is required but has no default would block saving a message
  for r in
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'chat_messages'
      and is_nullable = 'NO' and column_default is null
      and column_name not in ('id', 'conversation_id')
  loop
    execute format('alter table public.chat_messages alter column %I drop not null', r.column_name);
  end loop;

  -- old check rules on who sent the message
  for r in
    select conname from pg_constraint where conrelid = 'public.chat_messages'::regclass and contype = 'c'
  loop
    execute format('alter table public.chat_messages drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.chat_messages
  add constraint chat_messages_sender_type_check
  check (sender_type in ('visitor', 'agent', 'system', 'bot')) not valid;

create index if not exists chat_messages_conv_created_idx on public.chat_messages (conversation_id, created_at);

-- Show the result: the columns now in the table.
select column_name, data_type, is_nullable from information_schema.columns
where table_schema = 'public' and table_name = 'chat_messages' order by ordinal_position;
