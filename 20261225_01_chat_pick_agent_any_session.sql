-- Website chat: connect visitors to agents who are working from the Android app too.
-- WHY: chat_pick_agent only accepted an active "web" login session. An agent using the Android app has a "mobile"
-- session, so the visitor always got "Thank you, an agent will get back to you" even with the agent shown as Available.
-- It also compared roles case-sensitively. Safe to run more than once. Run in: Supabase > SQL Editor.
-- Nothing is deleted or changed in your data.

CREATE OR REPLACE FUNCTION public.chat_pick_agent(p_tenant uuid, p_project uuid, p_conversation uuid DEFAULT NULL::uuid, p_exclude uuid[] DEFAULT '{}'::uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_agent uuid;
  v_max integer;
  v_roles text[];
begin
  perform pg_advisory_xact_lock(hashtext('chat_pick:' || p_tenant::text));
  select s.max_open_chats, s.eligible_roles into v_max, v_roles from public.chat_settings s where s.tenant_id = p_tenant;
  v_max := coalesce(v_max, 3);
  v_roles := coalesce(nullif(v_roles, '{}'::text[]), array['agent','team_leader','team_lead','supervisor']);
  -- Compare roles in lower case on both sides ("Agent" in the settings must still match role "agent").
  select coalesce(array_agg(lower(btrim(x))), '{}'::text[]) into v_roles from unnest(v_roles) x;

  select c.user_id into v_agent from (
    select pr.user_id, pr.last_assigned_at,
      (select count(*) from public.chat_conversations cv
        where cv.assigned_to = pr.user_id and cv.ended_at is null and cv.status not in ('ended','closed')) as open_count
    from public.chat_agent_presence pr
    join public.profiles p on p.id = pr.user_id
    where pr.tenant_id = p_tenant
      and pr.is_available
      -- Laptop: must have checked in within 2 minutes. Phone app: Android pauses the app screen when the phone is locked or
      -- another app is open, so check-ins stop. An agent with a live app login stays eligible for 30 minutes after the last
      -- check-in, and the push notification wakes them when a chat arrives.
      and (pr.last_seen_at > now() - interval '120 seconds'
           or (pr.last_seen_at > now() - interval '30 minutes'
               and exists (select 1 from public.user_session_logs ms
                           where ms.user_id = pr.user_id and ms.status = 'active' and ms.device_type = 'mobile')))
      and p.tenant_id = p_tenant and coalesce(p.is_active, true) and lower(coalesce(p.status, 'active')) = 'active'
      and lower(p.role) = any (v_roles)
      and not (pr.user_id = any (coalesce(p_exclude, '{}')))
      and exists (select 1 from public.campaign_members m
                  where m.user_id = pr.user_id and (m.project_id = p_project or m.campaign_id = p_project))
      -- A live login on the laptop (web) OR on the Android app (mobile) counts. Agents working from the app were
      -- never picked before, because only "web" sessions were accepted.
      and exists (select 1 from public.user_session_logs s
                  where s.user_id = pr.user_id and s.status = 'active' and s.device_type in ('web','mobile'))
  ) c
  where c.open_count < v_max
  order by c.open_count asc, c.last_assigned_at asc nulls first, random()
  limit 1;

  if v_agent is null then return null; end if;

  update public.chat_agent_presence set last_assigned_at = now() where user_id = v_agent;
  if p_conversation is not null then
    update public.chat_conversations
       set assigned_to = v_agent, assigned_at = now(), status = 'assigned', updated_at = now()
     where id = p_conversation and tenant_id = p_tenant;
  end if;
  return v_agent;
end $function$
;

-- Keep the function callable only by the server (same as the security lockdown set it).
revoke all on function public.chat_pick_agent(uuid, uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.chat_pick_agent(uuid, uuid, uuid, uuid[]) to service_role;
