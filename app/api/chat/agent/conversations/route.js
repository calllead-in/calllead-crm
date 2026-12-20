import { NextResponse } from "next/server";
import { agentWho, isChatSupervisor, chatScopeAgentIds } from "@/lib/chatAgent.server";
import { chatTimeoutSeconds, isOverdue } from "@/lib/chatSweep.server";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

const DAY = 7 * 24 * 3600 * 1000; // ended chats stay listed for 7 days
const ts = (v) => (v ? new Date(v).getTime() || 0 : 0);

// Default: the agent's own chats. ?scope=all (supervisors only): every chat of the company.
// Open chats plus those ended in the last 24 hours, and the company's quick-reply answers.
export async function GET(req) {
  const w = await agentWho(req);
  if (w.error) return w.error;
  const { supabase, profile } = w;
  const scopeAll = new URL(req.url).searchParams.get("scope") === "all";
  if (scopeAll && !isChatSupervisor(profile)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });

  const scopeIds = scopeAll ? await chatScopeAgentIds(supabase, profile) : null;
  const build = () => {
    // "My chats" = assigned to me (same rule the header count uses), whatever tenant_id the row carries.
    let q = supabase.from("chat_conversations").select("*");
    q = scopeAll ? q.eq("tenant_id", profile.tenant_id) : q.eq("assigned_to", profile.id);
    // Supervisors see their own team (reporting hierarchy); tenant admin and admin see the whole company.
    if (scopeAll && scopeIds) q = q.in("assigned_to", [...scopeIds]);
    return q.limit(scopeAll ? 500 : 200);
  };
  let res = await build().order("created_at", { ascending: false });
  if (res.error) res = await build();
  if (res.error) return NextResponse.json({ error: "Could not load chats.", detail: String(res.error.message || "").slice(0, 160) }, { status: 500 });

  const cfg = await chatTimeoutSeconds(supabase, profile.tenant_id);
  const now = Date.now();

  let names = new Map();
  if (scopeAll) {
    const ids = [...new Set((res.data || []).map((c) => c.assigned_to).filter(Boolean))];
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, full_name").in("id", ids);
      names = new Map((profs || []).map((p) => [p.id, String(p.full_name || "").trim()]));
    }
  }

  const list = (res.data || [])
    .filter((c) => {
      const ended = Boolean(c.ended_at) || ["ended", "closed"].includes(c.status);
      return !ended || now - ts(c.ended_at || c.updated_at || c.created_at) < DAY;
    })
    .map((c) => {
      const ended = Boolean(c.ended_at) || ["ended", "closed"].includes(c.status);
      const lastV = ts(c.last_visitor_message_at);
      const lastA = ts(c.last_agent_message_at);
      return {
        id: c.id,
        status: ended ? "ended" : c.status,
        ended,
        is_mine: c.assigned_to === profile.id,
        agent_id: c.assigned_to || null,
        bucket: !ended ? "active" : c.end_reason === "no_response" ? "no_response" : "closed",
        continued_from: c.parent_conversation_id || null,
        agent_name: c.assigned_to ? names.get(c.assigned_to) || "" : "",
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
        needs_reply: !ended && c.assigned_to === profile.id && (lastA === 0 || lastV > lastA),
        overdue: isOverdue(c, cfg.seconds, now),
        transfers: Number(c.transfer_count) || 0,
        sort_at: Math.max(lastV, lastA, ts(c.assigned_at), ts(c.started_at || c.created_at)),
      };
    })
    .sort((a, b) => Number(a.ended) - Number(b.ended) || b.sort_at - a.sort_at);

  const { data: faqs } = scopeAll
    ? { data: [] }
    : await supabase.from("chat_faqs").select("id, question, answer").eq("tenant_id", profile.tenant_id).eq("is_active", true).order("sort_order", { ascending: true }).limit(40);

  const open = (res.data || []).filter((c) => !c.ended_at && !["ended", "closed"].includes(c.status)).length;
  const debug = { user: profile.id, tenant: profile.tenant_id, rows_found: (res.data || []).length, open_found: open, shown: list.length };
  return NextResponse.json({ ok: true, debug, supervisor: isChatSupervisor(profile), timeout_seconds: cfg.seconds, conversations: list, faqs: faqs || [] });
}
