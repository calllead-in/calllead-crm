-- Run once in the Supabase SQL editor. Safe to run again.
-- 1. The app offers Date and Radio campaign fields, but the database rejected them.
alter table public.call_fields drop constraint if exists call_fields_field_type_check;
alter table public.call_fields add constraint call_fields_field_type_check
  check (field_type in ('text', 'number', 'select', 'radio', 'date'));

-- 2. Give old prospects an Upload Type, so the Upload Type filter includes them.
update public.leads set lead_origin = case lower(trim(coalesce(source, '')))
    when 'csv_import' then 'csv'
    when 'api_ingest' then 'api'
    else 'manual' end
  where lead_origin is null;
