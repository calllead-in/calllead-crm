-- Rebrand: replace the old product names in text that is already SAVED in the database
-- (chat bot name / greeting / FAQ answers, company details, message templates, our own tenant name).
-- Old names replaced with "CallLead": S2C, S2C CRM, Simple2Call, Simple To Call, SmartCall.
-- Also "CallLead Solutions" (and "... Private Limited") becomes "CallLead Technologies" (company renamed).
--
-- HOW TO RUN (Supabase > SQL Editor):
--   1. Run it as it is: do_apply = false. It only PRINTS how many rows would change (see the "Messages" tab).
--   2. If the list looks right, change do_apply to true and run it again.
-- Safe to run more than once. Tables that do not exist are skipped.
--
-- Never touched on purpose: ids, public_key, telephony_type, provider, source (they hold technical values such as
-- 'simple2call' / 'smartcall'), and any column whose name contains email, url, website, domain, phone, token, secret.

do $$
declare
  do_apply constant boolean := false;      -- <== change to true for the real run
  old_names constant text := '(s2c[ _-]?crm|s2c|simple[ _-]?2[ _-]?call|simple[ _-]?to[ _-]?call|smart[ _-]?call)';
  pattern  constant text := '(s2c[ _-]?crm|s2c|simple[ _-]?2[ _-]?call|simple[ _-]?to[ _-]?call|smart[ _-]?call|calllead[ ]+solutions)';  -- anything to change
  tbl text;
  col record;
  n bigint;
  total bigint := 0;
  tables text[] := array[
    'chat_settings', 'chat_faqs', 'company_settings', 'tenants',
    'campaign_email_templates', 'campaign_sms_templates', 'campaign_whatsapp_templates'
  ];
begin
  foreach tbl in array tables loop
    if to_regclass('public.' || tbl) is null then
      raise notice 'skip % (table not found)', tbl;
      continue;
    end if;
    for col in
      select column_name
      from information_schema.columns
      where table_schema = 'public' and table_name = tbl
        and data_type in ('text', 'character varying')
        and column_name !~* '(^id$|_id$|email|url|website|domain|phone|token|secret|public_key|telephony_type|provider|source|status|code)'
    loop
      execute format('select count(*) from public.%I where %I ~* %L', tbl, col.column_name, pattern) into n;
      if n > 0 then
        raise notice '%.% : % row(s)%', tbl, col.column_name, n, case when do_apply then ' -> updated' else ' (preview only)' end;
        total := total + n;
        if do_apply then
          -- 1) old product names -> CallLead  2) "CallLead Solutions" -> "CallLead Technologies"
          execute format('update public.%I set %I = regexp_replace(regexp_replace(%I, %L, %L, %L), %L, %L, %L) where %I ~* %L',
                         tbl, col.column_name, col.column_name, old_names, 'CallLead', 'gi',
                         'calllead[ ]+solutions', 'CallLead Technologies', 'gi', col.column_name, pattern);
        end if;
      end if;
    end loop;
  end loop;
  raise notice 'TOTAL rows %: %', case when do_apply then 'updated' else 'that would change' end, total;
end $$;
