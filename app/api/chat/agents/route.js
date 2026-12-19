import { NextResponse } from "next/server";
import { requireChatAdmin } from "@/lib/chatAuth.server";
import { listChatAgents } from "@/lib/chatRouting.server";

export const dynamic = "force-dynamic";

// Company admin: who is in the chat campaign and who can receive chats right now.
export async function GET(req) {
  const a = await requireChatAdmin(req, new URL(req.url).searchParams.get("tenant_id"));
  if (a.error) return a.error;
  const { data: settings } = await a.supabase
    .from("chat_settings").select("enabled, project_id, max_open_chats").eq("tenant_id", a.tenantId).maybeSingle();
  if (!settings?.project_id) return NextResponse.json({ ok: true, enabled: false, agents: [] });
  const agents = await listChatAgents(a.supabase, a.tenantId, settings.project_id);
  return NextResponse.json({ ok: true, enabled: Boolean(settings.enabled), max_open_chats: settings.max_open_chats || 3, agents });
}
