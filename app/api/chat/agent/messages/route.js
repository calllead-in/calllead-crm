import { NextResponse } from "next/server";
import { agentWho, visibleConversation } from "@/lib/chatAgent.server";
import { fetchChatMessages } from "@/lib/chatMessages.server";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

// Messages of a chat the agent owns (supervisors can read any chat of their company). `after` returns only newer ones; the screen removes repeats by id.
export async function GET(req) {
  const w = await agentWho(req);
  if (w.error) return w.error;
  const { supabase, profile } = w;
  const u = new URL(req.url);
  const convo = await visibleConversation(supabase, profile, u.searchParams.get("id"));
  if (!convo) return NextResponse.json({ error: "Chat not found." }, { status: 404 });

  const { data, error } = await fetchChatMessages(supabase, convo.id, { after: u.searchParams.get("after") });
  if (error) {
    console.error("chat messages load failed:", error.message);
    return NextResponse.json({ error: "Could not load messages.", detail: String(error.message || "").slice(0, 200) }, { status: 500 });
  }
  const ended = Boolean(convo.ended_at) || ["ended", "closed"].includes(convo.status);
  return NextResponse.json({ ok: true, status: ended ? "ended" : convo.status, ended, messages: data });
}
