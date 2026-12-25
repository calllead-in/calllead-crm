// Who may take website chats: users whose role is allowed AND who are members of the Website Chat campaign.
// Server only. Used by the Chat tab (Account Setup) and when chat is switched on.
import { DEFAULT_ELIGIBLE_ROLES } from "@/lib/chatRouting.server";

const norm = (v) => String(v || "").trim().toLowerCase();

export function rolesOf(settings) {
  const r = Array.isArray(settings?.eligible_roles) && settings.eligible_roles.length ? settings.eligible_roles : DEFAULT_ELIGIBLE_ROLES;
  return r.map(norm).filter((role) => role !== "manager");
}

/** Active users of the company with an allowed role, each marked member or not. */
export async function chatCandidates(supabase, tenantId, projectId, roles) {
  const { data: profs } = await supabase
    .from("profiles").select("id, full_name, role, is_active").eq("tenant_id", tenantId).neq("is_active", false);
  const list = (profs || []).filter((p) => roles.includes(norm(p.role)));
  if (!list.length) return [];
  const { data: mem } = await supabase
    .from("campaign_members").select("user_id").or(`project_id.eq.${projectId},campaign_id.eq.${projectId}`).in("user_id", list.map((p) => p.id));
  const inSet = new Set((mem || []).map((m) => m.user_id));
  return list
    .map((p) => ({ id: p.id, name: p.full_name || "(no name)", role: p.role, member: inSet.has(p.id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Adds users to the chat campaign. Returns how many were added. */
export async function addChatMembers(supabase, tenantId, projectId, userIds) {
  let added = 0;
  for (const id of userIds) {
    const { data: ex } = await supabase.from("campaign_members").select("id").eq("user_id", id).or(`project_id.eq.${projectId},campaign_id.eq.${projectId}`).limit(1);
    if (ex?.length) continue;
    const { error } = await supabase.from("campaign_members").insert({ user_id: id, tenant_id: tenantId, project_id: projectId, campaign_id: projectId });
    if (!error) added += 1;
  }
  return added;
}

export async function addAllEligible(supabase, tenantId, projectId, settings) {
  const cands = await chatCandidates(supabase, tenantId, projectId, rolesOf(settings));
  return addChatMembers(supabase, tenantId, projectId, cands.filter((c) => !c.member).map((c) => c.id));
}
