import { NextResponse } from "next/server";
import { agentWho, ownConversation, updateTolerant } from "@/lib/chatAgent.server";
import { insertChatMessage } from "@/lib/chatMessages.server";

export const dynamic = "force-dynamic";

// The agent replies to the visitor. The first reply moves the chat from "assigned" to "active".
export async function POST(req) {
  const w = await agentWho(req);
  if (w.error) return w.error;
  const { supabase, profile } = w;
  const body = await req.json().catch(() => ({}));
  const text = String(body.message || "").trim().slice(0, 1000);
  if (!text) return NextResponse.json({ error: "Type a message first." }, { status: 400 });

  const convo = await ownConversation(supabase, profile, body.id);
  if (!convo) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
  if (convo.ended_at || ["ended", "closed"].includes(convo.status)) {
    return NextResponse.json({ error: "This chat has ended." }, { status: 409 });
  }

  const { data: msg, error } = await insertChatMessage(supabase, {
    tenant_id: profile.tenant_id, conversation_id: convo.id, sender_type: "agent", sender_id: profile.id, body: text,
  });
  if (error) {
    console.error("chat send failed:", error.message);
    return NextResponse.json({ error: "Could not send. Please try again.", detail: String(error.message || "").slice(0, 200) }, { status: 500 });
  }

  const now = new Date().toISOString();
  await updateTolerant(supabase, "chat_conversations", convo.id, { status: "active", last_agent_message_at: now, updated_at: now }, { status: "active" });

  return NextResponse.json({ ok: true, message: msg });
}
