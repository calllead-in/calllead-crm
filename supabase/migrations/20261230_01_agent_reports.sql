-- Agent reports: wrap time and follow-up SLA. Safe to run more than once.
-- History starts when this is run. Nothing here can block a lead or call save.

-- 1) When the agent first saved a disposition on a call.
alter table public.call_logs add column if not exists disposed_at timestamptz;

create or replace function public.cl_set_disposed_at() returns trigger
language plpgsql set search_path = public as $$
begin
  -- "Incoming Call Missed" is written by the phone sync, not by an agent.
  if new.disposed_at is null and coalesce(btrim(new.disposition), '') not in ('', 'Incoming Call Missed') then
    new.disposed_at := now();
  end if;
  return new;
end $$;

drop trigger if exists cl_call_logs_disposed_at on public.call_logs;
create trigger cl_call_logs_disposed_at before insert or update of disposition on public.call_logs
  for each row execute function public.cl_set_disposed_at();

-- 2) Follow-up history in the follow_ups table.
alter table public.follow_ups add column if not exists closed_at timestamptz;
create index if not exists idx_follow_ups_tenant_scheduled on public.follow_ups (tenant_id, scheduled_at);
create index if not exists idx_follow_ups_lead_open on public.follow_ups (lead_id) where closed_at is null;

-- History rows must not stop a user from being deleted.
alter table public.follow_ups drop constraint if exists follow_ups_agent_id_fkey;
alter table public.follow_ups add constraint follow_ups_agent_id_fkey
  foreign key (agent_id) references public.profiles(id) on delete cascade;

create or replace function public.cl_log_follow_up() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.follow_up_at is not distinct from old.follow_up_at then
    return new;
  end if;
  begin
    update public.follow_ups set closed_at = now(), status = 'cancelled'
      where lead_id = new.id and closed_at is null;
    if new.follow_up_at > now() - interval '1 hour' and new.assigned_to is not null and new.project_id is not null then
      insert into public.follow_ups (tenant_id, project_id, lead_id, agent_id, scheduled_at)
      values (new.tenant_id, new.project_id, new.id, new.assigned_to, new.follow_up_at);
    end if;
  exception when others then
    raise warning 'follow-up history not saved for lead %: %', new.id, sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists cl_leads_follow_up_history on public.leads;
create trigger cl_leads_follow_up_history after insert or update of follow_up_at on public.leads
  for each row execute function public.cl_log_follow_up();

-- Start with the follow-ups that are still ahead.
insert into public.follow_ups (tenant_id, project_id, lead_id, agent_id, scheduled_at)
select l.tenant_id, l.project_id, l.id, l.assigned_to, l.follow_up_at
from public.leads l
join public.profiles p on p.id = l.assigned_to
where l.follow_up_at > now() and l.project_id is not null
  and not exists (select 1 from public.follow_ups f where f.lead_id = l.id and f.closed_at is null);
