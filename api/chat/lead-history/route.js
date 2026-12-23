import { resolveLeadScope, applyLeadScope } from "@/lib/leadScope";
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { fetchChatMessages } from "@/lib/chatMessages.server";
import { UUID_RE } from "@/lib/chatAgent.server";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

const ts = (v) => (v ? new Date(v).getTime() || 0 : 0);

// Step 9: website chats of one lead, for the lead's history. Read only.
//   GET ?lead_id=...            -> list of chats (duration, agent, outcome, message counts)
//   GET ?conversation_id=...    -> the transcript of one chat
// Anyone who may open the lead (same company) can read its chats.
export async function GET(req) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) return NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 });
  const profile = caller.profile;
  if (!profile.tenant_id) return NextResponse.json({ error: "Not allowed." }, { status: 403 });

  const u = new URL(req.url);
  const convoId = u.searchParams.get("conversation_id");

  if (convoId) {
    if (!UUID_RE.test(convoId)) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    const { data: c } = await supabase.from("chat_conversations").select("id, tenant_id, lead_id").eq("id", convoId).maybeSingle();
    if (!c || c.tenant_id !== profile.tenant_id) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    if (c.lead_id) {
      const scope = await resolveLeadScope(supabase, profile.id, profile.role, profile.tenant_id);
      const { data: visible } = await applyLeadScope(supabase.from("leads").select("id").eq("id", c.lead_id), scope).maybeSingle();
      if (!visible) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    }
    const { data, error } = await fetchChatMessages(supabase, convoId, { limit: 500 });
    if (error) return NextResponse.json({ error: "Could not load the transcript." }, { status: 500 });
    return NextResponse.json({ ok: true, messages: data });
  }

  const leadId = u.searchParams.get("lead_id");
  if (!UUID_RE.test(String(leadId || ""))) return NextResponse.json({ ok: true, chats: [] });
  const { data: lead } = await supabase.from("leads").select("id, tenant_id").eq("id", leadId).maybeSingle();
  if (!lead || lead.tenant_id !== profile.tenant_id) return NextResponse.json({ ok: true, chats: [] });

  const scope = await resolveLeadScope(supabase, profile.id, profile.role, profile.tenant_id);
  const { data: visible } = await applyLeadScope(supabase.from("leads").select("id").eq("id", leadId), scope).maybeSingle();
  if (!visible) return NextResponse.json({ ok: true, chats: [] });

  const { data: convos, error } = await supabase
    .from("chat_conversations").select("*").eq("lead_id", leadId).eq("tenant_id", profile.tenant_id)
    .order("created_at", { ascending: false }).limit(30);
  if (error) return NextResponse.json({ error: "Could not load chats." }, { status: 500 });
  const list = convos || [];
  if (!list.length) return NextResponse.json({ ok: true, chats: [] });

  const agentIds = [...new Set(list.map((c) => c.assigned_to).filter(Boolean))];
  const names = new Map();
  if (agentIds.length) {
    const { data: profs } = await supabase.from("profiles").select("id, full_name").in("id", agentIds);
    (profs || []).forEach((p) => names.set(p.id, String(p.full_name || "").trim()));
  }

  // Message counts for all these chats in one query (chat messages are small; capped at 3000 rows).
  const counts = new Map();
  const { data: msgs } = await supabase
    .from("chat_messages").select("conversation_id, sender_type").in("conversation_id", list.map((c) => c.id)).limit(3000);
  (msgs || []).forEach((m) => {
    const k = counts.get(m.conversation_id) || { visitor: 0, agent: 0 };
    const t = String(m.sender_type || "").toLowerCase();
    if (t === "visitor") k.visitor += 1;
    else if (t === "agent") k.agent += 1;
    counts.set(m.conversation_id, k);
  });

  const chats = list.map((c) => {
    const k = counts.get(c.id) || { visitor: 0, agent: 0 };
    const ended = Boolean(c.ended_at) || ["ended", "closed"].includes(c.status);
    const start = ts(c.started_at || c.created_at);
    const end = ts(c.ended_at);
    let outcome = "Open";
    if (ended && c.end_reason === "no_response") outcome = "No response";
    else if (ended) outcome = k.agent > 0 ? (c.end_reason === "agent_ended" ? "Answered, ended by agent" : "Answered") : "Not answered";
    return {
      id: c.id,
      started_at: c.started_at || c.created_at || null,
      ended_at: c.ended_at || null,
      duration_seconds: ended && start && end && end >= start ? Math.round((end - start) / 1000) : null,
      agent_name: c.assigned_to ? names.get(c.assigned_to) || "" : "",
      outcome,
      ended,
      visitor_messages: k.visitor,
      agent_messages: k.agent,
      message_count: k.visitor + k.agent,
      page_url: c.page_url || c.source_url || "",
      continued_from: c.parent_conversation_id || null,
    };
  });
  return NextResponse.json({ ok: true, chats });
}
