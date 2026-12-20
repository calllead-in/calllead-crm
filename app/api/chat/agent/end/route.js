import { NextResponse } from "next/server";
import { agentWho, ownConversation, updateTolerant } from "@/lib/chatAgent.server";
import { insertChatMessage } from "@/lib/chatMessages.server";

export const dynamic = "force-dynamic";

// The agent ends their chat. The visitor's widget shows "This chat has ended".
export async function POST(req) {
  const w = await agentWho(req);
  if (w.error) return w.error;
  const { supabase, profile } = w;
  const body = await req.json().catch(() => ({}));
  const convo = await ownConversation(supabase, profile, body.id);
  if (!convo) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
  if (convo.ended_at || ["ended", "closed"].includes(convo.status)) return NextResponse.json({ ok: true, already: true });

  // reason "no_response": the customer stopped answering. A later message from the customer starts a NEW linked chat.
  const noResponse = body.reason === "no_response";
  const now = new Date().toISOString();
  const res = await updateTolerant(
    supabase, "chat_conversations", convo.id,
    { status: "ended", ended_at: now, ended_by: profile.id, end_reason: noResponse ? "no_response" : "agent_ended", updated_at: now },
    { status: "ended", ended_at: now }
  );
  if (res?.error) {
    console.error("chat end failed:", res.error.message);
    return NextResponse.json({ error: "Could not end the chat. Please try again." }, { status: 500 });
  }
  const who = String(profile.full_name || "").trim() || "the agent";
  await insertChatMessage(supabase, { tenant_id: profile.tenant_id, conversation_id: convo.id, sender_type: "system", body: noResponse ? `Marked as no response by ${who}.` : `Chat ended by ${who}.` });
  return NextResponse.json({ ok: true });
}
