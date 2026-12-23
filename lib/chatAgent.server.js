// Shared by the agent-side chat routes (Step 6). Server only.
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { getDescendantUserIds } from "@/lib/hierarchy";

export const UUID_RE = /^[0-9a-f-]{36}$/i;
export const OPEN_STATUSES = ["waiting", "assigned", "active", "transferred"];

export async function agentWho(req) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return { error: NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 }) };
  }
  const profile = caller.profile;
  if (!profile.tenant_id || profile.role === "super_admin") {
    return { error: NextResponse.json({ error: "Chat is for company users." }, { status: 403 }) };
  }
  return { supabase, profile };
}

/** Read-only routes: Super Admin may also view the chats of the tenant picked in the top bar, when chat is on there. */
export async function chatViewer(req) {
  const tenantId = new URL(req.url).searchParams.get("tenant_id");
  if (!tenantId) return agentWho(req);
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.profile?.role !== "super_admin" || !UUID_RE.test(tenantId)) return agentWho(req);
  const { data } = await supabase.from("chat_settings").select("enabled").eq("tenant_id", tenantId).maybeSingle();
  if (!data?.enabled) return { error: NextResponse.json({ error: "Chat is off for this company." }, { status: 403 }) };
  return { supabase, profile: { id: caller.profile.id, tenant_id: tenantId, role: "tenant_admin" }, viewOnly: true };
}

/** The conversation, only if it belongs to this agent's company and is assigned to this agent. */
export async function ownConversation(supabase, profile, id) {
  if (!UUID_RE.test(String(id || ""))) return null;
  // The agent's own chat is found by its id and assigned_to alone: a chat row saved with a different or empty
  // tenant_id must still be reachable by the agent it was given to.
  const { data } = await supabase.from("chat_conversations").select("*").eq("id", id).maybeSingle();
  if (!data || data.assigned_to !== profile.id) return null;
  return data;
}

// People who may see every chat of their company and the chat reports (read only).
export const SUPERVISOR_ROLES = ["tenant_admin", "admin", "manager", "supervisor", "team_leader", "team_lead"];
export const isChatSupervisor = (profile) => SUPERVISOR_ROLES.includes(String(profile?.role || "").trim().toLowerCase());

const scopeCache = new Map(); // tenant -> { at, profiles }

/**
 * Which agents' chats this person may see, following the reporting hierarchy (profiles.reports_to).
 * null = everyone in the company (tenant admin and admin). Otherwise a Set of user ids: the person and everyone below them.
 */
export async function chatScopeAgentIds(supabase, profile) {
  const role = String(profile?.role || "").trim().toLowerCase();
  if (role === "tenant_admin" || role === "admin") return null;
  let hit = scopeCache.get(profile.tenant_id);
  if (!hit || Date.now() - hit.at > 30000) {
    const { data } = await supabase.from("profiles").select("id, reports_to").eq("tenant_id", profile.tenant_id).limit(5000);
    hit = { at: Date.now(), profiles: data || [] };
    scopeCache.set(profile.tenant_id, hit);
    if (scopeCache.size > 200) scopeCache.clear();
  }
  return getDescendantUserIds(hit.profiles, profile.id);
}

/** The conversation if it is the agent's own, or if it belongs to someone below this person in the hierarchy. */
export async function visibleConversation(supabase, profile, id) {
  if (!UUID_RE.test(String(id || ""))) return null;
  const { data } = await supabase.from("chat_conversations").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  if (data.assigned_to === profile.id) return data;
  if (isChatSupervisor(profile) && data.tenant_id === profile.tenant_id) {
    const scope = await chatScopeAgentIds(supabase, profile);
    if (scope === null) return data;
    if (data.assigned_to && scope.has(String(data.assigned_to))) return data;
  }
  return null;
}

export function rejectedColumn(err) {
  const msg = String(err?.message || "");
  const m =
    msg.match(/Could not find the '([^']+)' column/i) ||
    msg.match(/column "?(?:[a-z_]+\.)?([a-z_]+)"? (?:of relation "?[a-z_]+"? )?does not exist/i);
  return m ? m[1] : null;
}

/** Update that drops columns this database does not have. If it still fails, retries with only the `minimal` fields. */
export async function updateTolerant(supabase, table, id, row, minimal) {
  let r = { ...row };
  let res = null;
  for (let i = 0; i < 12; i += 1) {
    res = await supabase.from(table).update(r).eq("id", id);
    if (!res.error) return res;
    const col = rejectedColumn(res.error);
    if (!col || !(col in r) || col === "status") break;
    delete r[col];
  }
  if (res?.error && minimal) res = await supabase.from(table).update(minimal).eq("id", id);
  return res;
}
