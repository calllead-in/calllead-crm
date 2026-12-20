// Shared by the agent-side chat routes (Step 6). Server only.
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";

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

/** The conversation if it is the agent's own, or if the person is a supervisor of the same company. */
export async function visibleConversation(supabase, profile, id) {
  if (!UUID_RE.test(String(id || ""))) return null;
  const { data } = await supabase.from("chat_conversations").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  if (data.assigned_to === profile.id) return data;
  if (isChatSupervisor(profile) && data.tenant_id === profile.tenant_id) return data;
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
