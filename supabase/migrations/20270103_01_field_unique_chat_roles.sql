-- Safe to run more than once.

-- Stops two requests sent at the same moment from creating the same campaign field.
-- Skipped, with a notice, if duplicate rows already exist.
do $$
begin
  create unique index if not exists call_fields_project_key_uniq
    on public.call_fields (project_id, lower(field_key));
exception when unique_violation then
  raise notice 'Duplicate campaign fields exist. Delete the extra ones, then run this again.';
end $$;

-- "Managers" is no longer a role that can take chats.
update public.chat_settings
  set eligible_roles = coalesce(nullif(array_remove(eligible_roles, 'manager'), '{}'::text[]), array['agent'])
  where 'manager' = any (eligible_roles);
