// Chat agent availability and distribution (Step 5). Server only.
// An agent can receive chats only when: chat is on, the role is allowed, they are in the chat campaign,
// they switched "Available for chat" ON, and their browser checked in within PING_STALE_SECONDS.
// The actual pick (fewest open chats, then longest since last chat) runs in the SQL function chat_pick_agent.

export const PING_STALE_SECONDS = 120;
export const DEFAULT_ELIGIBLE_ROLES = ["agent", "team_leader", "team_lead", "supervisor"];
export const DEFAULT_MAX_OPEN_CHATS = 3;

const norm = (v) => String(v || "").trim().toLowerCase();

export function isFresh(ts) {
  const t = ts ? new Date(ts).getTime() : NaN;
  return Number.isFinite(t) && Date.now() - t < PING_STALE_SECONDS * 1000;
}

export async function openChatCount(supabase, userId) {
  const { count } = await supabase
    .from("chat_conversations")
    .select("id", { count: "exact", head: true })
    .eq("assigned_to", userId)
    .is("ended_at", null)
    .not("status", "in", "(ended,closed)");
  return count || 0;
}

/** Everything the agent's switch needs: may this person take chats, and are they available now? */
export async function agentChatState(supabase, profile) {
  const tenantId = profile?.tenant_id;
  const base = { chat_enabled: false, role_ok: false, in_campaign: false, eligible: false, available: false, open_chats: 0, max_open_chats: DEFAULT_MAX_OPEN_CHATS };
  if (!tenantId || !profile?.id) return base;

  const { data: settings } = await supabase
    .from("chat_settings")
    .select("enabled, project_id, max_open_chats, eligible_roles")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (!settings?.enabled || !settings.project_id) return base;

  const roles = (settings.eligible_roles?.length ? settings.eligible_roles : DEFAULT_ELIGIBLE_ROLES).map(norm);
  const roleOk = roles.includes(norm(profile.role));
  const { data: member } = await supabase
    .from("campaign_members")
    .select("id")
    .eq("user_id", profile.id)
    .or(`project_id.eq.${settings.project_id},campaign_id.eq.${settings.project_id}`)
    .limit(1);
  const inCampaign = Boolean(member?.length);
  const eligible = roleOk && inCampaign && profile.is_active !== false;

  const { data: pres } = await supabase
    .from("chat_agent_presence")
    .select("is_available, last_seen_at")
    .eq("user_id", profile.id)
    .maybeSingle();

  return {
    chat_enabled: true,
    role_ok: roleOk,
    in_campaign: inCampaign,
    eligible,
    available: Boolean(eligible && pres?.is_available && isFresh(pres.last_seen_at)),
    switched_on: Boolean(pres?.is_available),
    open_chats: await openChatCount(supabase, profile.id),
    max_open_chats: settings.max_open_chats || DEFAULT_MAX_OPEN_CHATS,
  };
}

/** Switch an agent on or off. Works whether or not a presence row exists yet. */
export async function setAgentAvailability(supabase, profile, on) {
  const row = { is_available: Boolean(on), last_seen_at: new Date().toISOString() };
  const { data: existing } = await supabase.from("chat_agent_presence").select("user_id").eq("user_id", profile.id).maybeSingle();
  if (existing) return supabase.from("chat_agent_presence").update(row).eq("user_id", profile.id);
  return supabase.from("chat_agent_presence").insert({ user_id: profile.id, tenant_id: profile.tenant_id, ...row });
}

/** Chooses an agent for a new conversation and records the assignment. Returns { agent: { id, name } | null }. */
export async function assignConversation(supabase, { tenantId, projectId, conversationId, exclude = [] }) {
  const { data, error } = await supabase.rpc("chat_pick_agent", {
    p_tenant: tenantId,
    p_project: projectId,
    p_conversation: conversationId,
    p_exclude: exclude,
  });
  if (error) {
    console.error("chat assign failed:", error.message);
    return { agent: null, error: error.message };
  }
  if (!data) return { agent: null };
  const { data: prof } = await supabase.from("profiles").select("full_name").eq("id", data).maybeSingle();
  return { agent: { id: data, name: String(prof?.full_name || "").trim() || "an agent" } };
}

/** Admin view: members of the chat campaign with their live chat status. */
export async function listChatAgents(supabase, tenantId, projectId) {
  const { data: members } = await supabase
    .from("campaign_members")
    .select("user_id")
    .or(`project_id.eq.${projectId},campaign_id.eq.${projectId}`);
  const ids = [...new Set((members || []).map((m) => m.user_id).filter(Boolean))];
  if (!ids.length) return [];
  const [{ data: profs }, { data: pres }, { data: sess }, { data: open }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, role, is_active").eq("tenant_id", tenantId).in("id", ids),
    supabase.from("chat_agent_presence").select("user_id, is_available, last_seen_at, last_assigned_at").in("user_id", ids),
    supabase.from("user_session_logs").select("user_id").in("user_id", ids).eq("status", "active").eq("device_type", "web"),
    supabase.from("chat_conversations").select("assigned_to").in("assigned_to", ids).is("ended_at", null).not("status", "in", "(ended,closed)"),
  ]);
  const presBy = new Map((pres || []).map((p) => [p.user_id, p]));
  const online = new Set((sess || []).map((s) => s.user_id));
  const openBy = new Map();
  (open || []).forEach((o) => openBy.set(o.assigned_to, (openBy.get(o.assigned_to) || 0) + 1));
  return (profs || []).map((p) => {
    const pr = presBy.get(p.id);
    return {
      id: p.id,
      name: p.full_name,
      role: p.role,
      logged_in: online.has(p.id),
      available_now: Boolean(pr?.is_available && isFresh(pr.last_seen_at) && online.has(p.id) && p.is_active),
      open_chats: openBy.get(p.id) || 0,
      last_assigned_at: pr?.last_assigned_at || null,
    };
  }).sort((a, b) => Number(b.available_now) - Number(a.available_now) || String(a.name).localeCompare(String(b.name)));
}
