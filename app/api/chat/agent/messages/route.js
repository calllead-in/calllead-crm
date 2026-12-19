import { NextResponse } from "next/server";
import { agentWho, ownConversation } from "@/lib/chatAgent.server";

export const dynamic = "force-dynamic";

// Messages of one of the agent's own chats. `after` (a timestamp) returns only newer ones; the screen removes repeats by id.
export async function GET(req) {
  const w = await agentWho(req);
  if (w.error) return w.error;
  const { supabase, profile } = w;
  const u = new URL(req.url);
  const convo = await ownConversation(supabase, profile, u.searchParams.get("id"));
  if (!convo) return NextResponse.json({ error: "Chat not found." }, { status: 404 });

  let q = supabase
    .from("chat_messages")
    .select("id, sender_type, sender_id, body, created_at")
    .eq("conversation_id", convo.id)
    .order("created_at", { ascending: true })
    .limit(300);
  const after = u.searchParams.get("after");
  if (after && !Number.isNaN(Date.parse(after))) q = q.gte("created_at", after);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: "Could not load messages." }, { status: 500 });

  const ended = Boolean(convo.ended_at) || ["ended", "closed"].includes(convo.status);
  return NextResponse.json({ ok: true, status: ended ? "ended" : convo.status, ended, messages: data || [] });
}
