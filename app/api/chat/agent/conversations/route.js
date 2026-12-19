import { NextResponse } from "next/server";
import { agentWho } from "@/lib/chatAgent.server";

export const dynamic = "force-dynamic";

const DAY = 24 * 3600 * 1000;
const ts = (v) => (v ? new Date(v).getTime() || 0 : 0);

// The agent's own chats (open ones, plus those ended in the last 24 hours) and the company's quick-reply answers.
export async function GET(req) {
  const w = await agentWho(req);
  if (w.error) return w.error;
  const { supabase, profile } = w;

  let res = await supabase.from("chat_conversations").select("*").eq("tenant_id", profile.tenant_id).eq("assigned_to", profile.id).order("created_at", { ascending: false }).limit(100);
  if (res.error) res = await supabase.from("chat_conversations").select("*").eq("tenant_id", profile.tenant_id).eq("assigned_to", profile.id).limit(100);
  if (res.error) return NextResponse.json({ error: "Could not load chats." }, { status: 500 });

  const now = Date.now();
  const list = (res.data || [])
    .filter((c) => !c.ended_at || now - ts(c.ended_at) < DAY)
    .filter((c) => !["ended", "closed"].includes(c.status) || now - ts(c.ended_at || c.updated_at || c.created_at) < DAY)
    .map((c) => {
      const ended = Boolean(c.ended_at) || ["ended", "closed"].includes(c.status);
      const lastV = ts(c.last_visitor_message_at);
      const lastA = ts(c.last_agent_message_at);
      return {
        id: c.id,
        status: ended ? "ended" : c.status,
        ended,
        visitor_name: c.visitor_name || "Visitor",
        visitor_phone: c.visitor_phone || "",
        visitor_email: c.visitor_email || "",
        page_url: c.page_url || c.source_url || "",
        lead_id: c.lead_id || null,
        started_at: c.started_at || c.created_at || null,
        assigned_at: c.assigned_at || null,
        ended_at: c.ended_at || null,
        last_visitor_message_at: c.last_visitor_message_at || null,
        last_agent_message_at: c.last_agent_message_at || null,
        needs_reply: !ended && (lastA === 0 || lastV > lastA),
        sort_at: Math.max(lastV, lastA, ts(c.assigned_at), ts(c.started_at || c.created_at)),
      };
    })
    .sort((a, b) => Number(a.ended) - Number(b.ended) || b.sort_at - a.sort_at);

  const { data: faqs } = await supabase
    .from("chat_faqs").select("id, question, answer").eq("tenant_id", profile.tenant_id).eq("is_active", true).order("sort_order", { ascending: true }).limit(40);

  return NextResponse.json({ ok: true, conversations: list, faqs: faqs || [] });
}
