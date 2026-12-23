-- Website chat: why is nobody picked? Run in Supabase > SQL Editor (read only, changes nothing).
-- One row per person in the chat campaign. A "false" in the last columns shows what is missing.
with cfg as (
  select s.tenant_id, s.project_id, coalesce(s.max_open_chats, 3) as max_open,
         coalesce(nullif(s.eligible_roles, '{}'::text[]), array['agent','team_leader','team_lead','supervisor']) as roles
  from public.chat_settings s where s.enabled
)
select
  p.full_name,
  p.role,
  coalesce(p.is_active, true)                                           as is_active,
  coalesce(p.status, 'active')                                          as status,
  (lower(p.role) in (select lower(btrim(x)) from unnest(c.roles) x))    as role_allowed,
  coalesce(pr.is_available, false)                                      as switch_on,
  round(extract(epoch from (now() - pr.last_seen_at)))::int             as seconds_since_last_ping,
  coalesce(pr.last_seen_at > now() - interval '120 seconds', false)     as ping_fresh,
  exists (select 1 from public.user_session_logs s where s.user_id = p.id and s.status = 'active' and s.device_type = 'web')    as laptop_session,
  exists (select 1 from public.user_session_logs s where s.user_id = p.id and s.status = 'active' and s.device_type = 'mobile') as app_session,
  (select count(*) from public.chat_conversations cv where cv.assigned_to = p.id and cv.ended_at is null and cv.status not in ('ended','closed')) as open_chats,
  c.max_open
from cfg c
join public.campaign_members m on (m.project_id = c.project_id or m.campaign_id = c.project_id)
join public.profiles p on p.id = m.user_id and p.tenant_id = c.tenant_id
left join public.chat_agent_presence pr on pr.user_id = p.id
order by p.full_name;
