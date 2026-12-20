import { NextResponse } from "next/server";
import { requireChatAdmin } from "@/lib/chatAuth.server";
import { listChatAgents } from "@/lib/chatRouting.server";
import { chatCandidates, addChatMembers, addAllEligible, rolesOf } from "@/lib/chatAgentsAdmin.server";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

async function chatSettings(a) {
  const { data } = await a.supabase
    .from("chat_settings").select("enabled, project_id, max_open_chats, eligible_roles").eq("tenant_id", a.tenantId).maybeSingle();
  return data;
}

// Company admin: who is in the chat campaign, who can receive chats right now, and who could be added.
export async function GET(req) {
  const a = await requireChatAdmin(req, new URL(req.url).searchParams.get("tenant_id"));
  if (a.error) return a.error;
  const settings = await chatSettings(a);
  if (!settings?.project_id) return NextResponse.json({ ok: true, enabled: false, agents: [], candidates: [] });
  const [agents, candidates] = await Promise.all([
    listChatAgents(a.supabase, a.tenantId, settings.project_id),
    chatCandidates(a.supabase, a.tenantId, settings.project_id, rolesOf(settings)),
  ]);
  return NextResponse.json({ ok: true, enabled: Boolean(settings.enabled), max_open_chats: settings.max_open_chats || 3, agents, candidates });
}

// body: { user_ids: [...] } adds those users, { all: true } adds every eligible user. Only users with an allowed role.
export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const a = await requireChatAdmin(req, body.tenant_id);
  if (a.error) return a.error;
  const settings = await chatSettings(a);
  if (!settings?.project_id) return NextResponse.json({ error: "Switch chat on first." }, { status: 400 });
  let added = 0;
  if (body.all === true) added = await addAllEligible(a.supabase, a.tenantId, settings.project_id, settings);
  else {
    const cands = await chatCandidates(a.supabase, a.tenantId, settings.project_id, rolesOf(settings));
    const ok = new Set(cands.filter((c) => !c.member).map((c) => c.id));
    const ids = (Array.isArray(body.user_ids) ? body.user_ids : []).filter((id) => ok.has(id));
    added = await addChatMembers(a.supabase, a.tenantId, settings.project_id, ids);
  }
  return NextResponse.json({ ok: true, added });
}

// body: { user_id } removes one person from the chat campaign and switches their chat off.
export async function DELETE(req) {
  const body = await req.json().catch(() => ({}));
  const a = await requireChatAdmin(req, body.tenant_id);
  if (a.error) return a.error;
  const settings = await chatSettings(a);
  const uid = String(body.user_id || "");
  if (!settings?.project_id || !uid) return NextResponse.json({ error: "Missing user." }, { status: 400 });
  const { data: p } = await a.supabase.from("profiles").select("id").eq("id", uid).eq("tenant_id", a.tenantId).maybeSingle();
  if (!p) return NextResponse.json({ error: "User not found in this company." }, { status: 404 });
  await a.supabase.from("campaign_members").delete().eq("user_id", uid).or(`project_id.eq.${settings.project_id},campaign_id.eq.${settings.project_id}`);
  await a.supabase.from("chat_agent_presence").update({ is_available: false }).eq("user_id", uid);
  return NextResponse.json({ ok: true });
}
