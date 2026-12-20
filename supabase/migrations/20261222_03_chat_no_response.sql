-- Step 9b: "No response" chats and re-opened chats. Safe to run more than once.
alter table public.chat_conversations add column if not exists end_reason text;
alter table public.chat_conversations add column if not exists ended_by uuid;
alter table public.chat_conversations add column if not exists parent_conversation_id uuid;
create index if not exists chat_conversations_parent_idx on public.chat_conversations (parent_conversation_id);
create index if not exists chat_conversations_assigned_idx on public.chat_conversations (assigned_to, created_at desc);
