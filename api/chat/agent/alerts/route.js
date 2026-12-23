import { NextResponse } from "next/server";
import { agentWho } from "@/lib/chatAgent.server";
import { sweepOverdue, chatTimeoutSeconds, isOverdue } from "@/lib/chatSweep.server";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

const ts = (v) => (v ? new Date(v).getTime() || 0 : 0);

// Light check used by the bell: the agent's open chats and which ones need a reply. Called every few seconds.
// It also runs the reply-timeout check for the whole company (Step 8).
export async function GET(req) {
  const w = await agentWho(req);
  if (w.error) return w.error;
  const { supabase, profile } = w;

  await sweepOverdue(supabase, profile.tenant_id).catch((e) => console.warn("chat sweep:", e?.message || e));
  const cfg = await chatTimeoutSeconds(supabase, profile.tenant_id);

  const { data, error } = await supabase
    .from("chat_conversations")
    .select("id, status, visitor_name, assigned_at, ended_at, last_visitor_message_at, last_agent_message_at")
    .eq("assigned_to", profile.id)
    .is("ended_at", null)
    .not("status", "in", "(ended,closed)")
    .limit(50);
  if (error) return NextResponse.json({ error: "Could not check chats." }, { status: 500 });
  const items = (data || []).map((c) => {
    const lastV = ts(c.last_visitor_message_at);
    const lastA = ts(c.last_agent_message_at);
    return {
      id: c.id,
      name: c.visitor_name || "Visitor",
      last_visitor_ms: lastV,
      assigned_ms: ts(c.assigned_at),
      needs_reply: lastA === 0 || lastV > lastA,
      overdue: isOverdue(c, cfg.seconds),
    };
  });
  return NextResponse.json({ ok: true, timeout_seconds: cfg.seconds, items });
}
