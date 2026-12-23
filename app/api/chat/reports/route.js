import { NextResponse } from "next/server";
import { chatViewer, isChatSupervisor, chatScopeAgentIds } from "@/lib/chatAgent.server";
import { fetchChatMessages } from "@/lib/chatMessages.server";

export const dynamic = "force-dynamic";

const IST_MS = 5.5 * 3600 * 1000;
const ts = (v) => (v ? new Date(v).getTime() || 0 : 0);
const avg = (arr) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);
const istDay = (ms) => new Date(ms + IST_MS).toISOString().slice(0, 10);

function range(url) {
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
  const to = ok(url.searchParams.get("to")) ? url.searchParams.get("to") : istDay(Date.now());
  const from = ok(url.searchParams.get("from")) ? url.searchParams.get("from") : istDay(Date.now() - 6 * 86400000);
  return { from, to, fromIso: new Date(`${from}T00:00:00+05:30`).toISOString(), toIso: new Date(`${to}T23:59:59.999+05:30`).toISOString() };
}

// Chat report for supervisors: totals, per-agent and per-day numbers for a date range (India time).
export async function GET(req) {
  const w = await chatViewer(req);
  if (w.error) return w.error;
  const { supabase, profile } = w;
  if (!isChatSupervisor(profile)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });

  const url = new URL(req.url);
  const r = range(url);
  // Follows the reporting hierarchy: tenant admin and admin see the whole company, everyone else their own team.
  const scopeIds = await chatScopeAgentIds(supabase, profile);
  const build = (col) => {
    let q = supabase.from("chat_conversations").select("*").eq("tenant_id", profile.tenant_id).gte(col, r.fromIso).lte(col, r.toIso);
    if (scopeIds) q = q.in("assigned_to", [...scopeIds]);
    return q.limit(3000);
  };
  let res = await build("created_at");
  if (res.error) res = await build("started_at");
  if (res.error) return NextResponse.json({ error: "Could not load chats." }, { status: 500 });
  const rows = res.data || [];

  // First agent reply time for answered chats.
  const firstReply = new Map();
  const answered = rows.filter((c) => c.last_agent_message_at).slice(0, 600);
  for (let i = 0; i < answered.length; i += 8) {
    await Promise.all(answered.slice(i, i + 8).map(async (c) => {
      const { data } = await fetchChatMessages(supabase, c.id, { limit: 100 });
      const first = (data || []).find((m) => m.sender_type === "agent");
      if (first?.created_at) firstReply.set(c.id, ts(first.created_at));
    }));
  }

  const startOf = (c) => ts(c.started_at || c.created_at);
  const metrics = (list) => {
    const withReply = list.filter((c) => c.last_agent_message_at);
    const frt = withReply.map((c) => (firstReply.has(c.id) ? Math.round((firstReply.get(c.id) - startOf(c)) / 1000) : null)).filter((v) => v !== null && v >= 0);
    const dur = list.filter((c) => c.ended_at && c.last_agent_message_at).map((c) => Math.round((ts(c.ended_at) - startOf(c)) / 1000)).filter((v) => v >= 0);
    const isEnded = (c) => Boolean(c.ended_at) || ["ended", "closed"].includes(c.status);
    return {
      open: list.filter((c) => !isEnded(c)).length,
      no_response: list.filter((c) => isEnded(c) && c.end_reason === "no_response").length,
      closed: list.filter((c) => isEnded(c) && c.end_reason !== "no_response").length,
      continued: list.filter((c) => c.parent_conversation_id).length,
      chats: list.length,
      answered: withReply.length,
      unanswered: list.length - withReply.length,
      reassigned: list.filter((c) => (Number(c.transfer_count) || 0) > 0).length,
      avg_first_reply_sec: avg(frt),
      avg_duration_sec: avg(dur),
    };
  };

  const byAgent = new Map();
  rows.forEach((c) => { const k = c.assigned_to || "none"; byAgent.set(k, [...(byAgent.get(k) || []), c]); });
  const ids = [...byAgent.keys()].filter((k) => k !== "none");
  const { data: profs } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const nameOf = new Map((profs || []).map((p) => [p.id, String(p.full_name || "").trim() || "Agent"]));
  const agents = [...byAgent.entries()]
    .map(([k, list]) => ({ agent: k === "none" ? "Not assigned to anyone" : nameOf.get(k) || "Agent", ...metrics(list) }))
    .sort((a, b) => b.chats - a.chats);

  const byDay = new Map();
  rows.forEach((c) => { const k = istDay(startOf(c)); byDay.set(k, [...(byDay.get(k) || []), c]); });
  const days = [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([day, list]) => ({ day, ...metrics(list) }));

  return NextResponse.json({
    ok: true, from: r.from, to: r.to, truncated: rows.length >= 3000,
    totals: { ...metrics(rows), open_now: rows.filter((c) => !c.ended_at && !["ended", "closed"].includes(c.status)).length },
    agents, days,
  });
}
