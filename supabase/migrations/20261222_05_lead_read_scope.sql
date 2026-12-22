create or replace function public.can_see_lead(p_tenant uuid, p_project uuid, p_assigned uuid)
returns boolean language sql stable security definer set search_path = public as $$
  with recursive me as (
    select id, tenant_id, lower(role) as role from profiles where id = auth.uid() and is_active is not false
  ), team as (
    select id from me
    union
    select p.id from profiles p join team t on p.reports_to = t.id join me on p.tenant_id = me.tenant_id
    where me.role in ('supervisor','sv','team_leader','team_lead','tl')
  )
  select exists (select 1 from me where me.tenant_id = p_tenant and (
    me.role in ('tenant_admin','admin')
    or p_assigned in (select id from team)
    or (p_assigned is null and p_project in (
      select project_id from campaign_members where user_id in (select id from team)
      union select project_id from leads where assigned_to in (select id from team)))
  ));
$$;
revoke all on function public.can_see_lead(uuid, uuid, uuid) from public, anon;
grant execute on function public.can_see_lead(uuid, uuid, uuid) to authenticated, service_role;

-- Extra permissive policies are OR'ed together, so remove every old one first.
do $$ declare r record; begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'leads'
           and policyname <> 'super_admin_all_leads' loop
    execute format('drop policy %I on public.leads', r.policyname);
  end loop;
end $$;
create policy leads_read_scoped on public.leads for select to authenticated
  using (public.can_see_lead(tenant_id, project_id, assigned_to));
