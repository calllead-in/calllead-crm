-- Read only. Both of the first two queries should return NO rows.
select relname as rls_off from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity;

select p.oid::regprocedure as callable_by_public_key from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute');

-- Expect false.
select has_table_privilege('authenticated', 'public.profiles', 'update') as can_edit_profiles;
