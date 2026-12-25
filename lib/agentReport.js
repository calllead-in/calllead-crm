// Agent report maths (pure functions, no React, no database). Used by /api/reports/agents.
import { getRealEnd } from "@/lib/sessionIdle";
import { normalizeCallDirection } from "@/lib/callClassification";
import { isAndroidCall } from "@/lib/callMerge";

export const FOLLOW_UP_GRACE_MS = 30 * 60 * 1000; // a follow-up call this late still counts as on time
export const MAX_WRAP_MS = 30 * 60 * 1000; // a later disposition is an after-the-fact edit, not wrap-up
const SAVE_EARLY_MS = 60 * 1000;
const OWN_CALL_MS = 2 * 60 * 1000; // the call saved together with a new follow-up does not complete it

const time = (v) => (v ? new Date(v).getTime() : NaN);
const startOf = (c) => time(c.started_at || c.created_at);
const phoneKey = (c) => c.lead_id || String(c.phone || "").replace(/\D/g, "").slice(-10) || c.id;

// One real call can be two rows: the dialer's (saved after the call) and the phone's (real talk time).
// The dialer row is matched when it was saved between the call start and 30 minutes after the call end.
export function pairCalls(rows) {
  const groups = new Map();
  for (const r of rows || []) {
    const k = `${r.agent_id}|${phoneKey(r)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const out = [];
  for (const group of groups.values()) {
    group.sort((a, b) => startOf(a) - startOf(b));
    const webs = group.filter((c) => !isAndroidCall(c));
    const used = new Set();
    for (const d of group.filter(isAndroidCall)) {
      const from = startOf(d) - SAVE_EARLY_MS;
      const to = startOf(d) + (Number(d.duration_seconds) || 0) * 1000 + MAX_WRAP_MS;
      const w = webs.find((x) => !used.has(x.id) && time(x.created_at) >= from && time(x.created_at) <= to);
      if (w) used.add(w.id);
      out.push({ phone: d, web: w || null });
    }
    for (const w of webs) if (!used.has(w.id)) out.push({ phone: null, web: w });
  }
  return out.map(toCall);
}

function toCall({ phone, web }) {
  const main = phone || web;
  const seconds = Math.max(0, Number(main.duration_seconds) || 0);
  const direction = normalizeCallDirection(main);
  const outcome = String(phone?.call_outcome || "");
  // Phone rows know whether the call was picked up. Dialer-only rows rely on the agent's disposition.
  const answered = outcome
    ? outcome.endsWith("_connected") && !outcome.endsWith("_not_connected")
    : main.call_status
      ? main.call_status !== "not_connected"
      : seconds > 0;
  const disposedAt = time(web?.disposed_at || phone?.disposed_at);
  const endedAt = time(phone?.ended_at || web?.ended_at);
  const gap = disposedAt - endedAt;
  const wrap = gap >= 0 && gap <= MAX_WRAP_MS ? Math.round(gap / 1000) : null;
  const dispositions = [phone, web]
    .flatMap((r) => (r ? [r.disposition, r.disposition_name, r.custom_fields?.secondary_disposition] : []))
    .join(" ")
    .toLowerCase();
  return {
    web,
    phone,
    agent_id: String(main.agent_id || ""),
    lead_id: main.lead_id || "",
    project_id: web?.project_id || phone?.project_id || "",
    at: startOf(main),
    inbound: direction === "incoming" || direction === "missed",
    answered,
    talk: answered ? seconds : 0,
    wrap,
    voicemail: /voice\s?mail/.test(dispositions),
  };
}

// Seconds logged in inside [from, to]. Overlapping web and mobile sessions are counted once.
export function loginSeconds(sessions, from, to, now = Date.now()) {
  const spans = (sessions || [])
    .map((s) => {
      const start = time(s.logged_in_at);
      const realEnd = getRealEnd(s, now);
      const end = realEnd ? time(realEnd) : now;
      return [Math.max(start, from), Math.min(end, to, now)];
    })
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let covered = -Infinity;
  for (const [a, b] of spans) {
    if (b <= covered) continue;
    total += b - Math.max(a, covered);
    covered = b;
  }
  return Math.round(total / 1000);
}

// followUps: rows logged by the database trigger. calls: paired calls (any agent).
// met = lead called by due time + grace; late = called after that; missed = not called;
// pending = not due yet; rows moved or cleared before they were due are left out.
export function followUpResults(followUps, calls, now = Date.now()) {
  const byLead = new Map();
  for (const c of calls || []) {
    if (!c.lead_id) continue;
    if (!byLead.has(c.lead_id)) byLead.set(c.lead_id, []);
    byLead.get(c.lead_id).push(c.at);
  }
  return (followUps || []).map((f) => {
    const due = time(f.scheduled_at) + FOLLOW_UP_GRACE_MS;
    const closed = time(f.closed_at); // NaN while this is still the lead's follow-up
    const until = Number.isNaN(closed) ? Infinity : closed + OWN_CALL_MS;
    const from = time(f.created_at) + OWN_CALL_MS;
    const hits = (byLead.get(f.lead_id) || []).filter((t) => t >= from && t <= until);
    let result;
    if (hits.length) result = Math.min(...hits) <= due ? "met" : "late";
    else if (closed <= due) result = "dropped";
    else result = now > due ? "missed" : "pending";
    return { agent_id: String(f.agent_id), result };
  });
}

// One row per agent, ranked by utilisation, then answered calls, then talk time.
// calls = every campaign (used for time figures); campaignId narrows the call counts only.
export function buildAgentRows({ agents, calls, sessions, followUps, from, to, campaignId, now = Date.now() }) {
  const follow = followUps ? followUpResults(followUps, calls, now) : null;
  const rows = (agents || []).map((a) => {
    const all = calls.filter((c) => c.agent_id === a.id && c.at >= from && c.at <= to);
    const mine = campaignId ? all.filter((c) => c.project_id === campaignId) : all;
    const answered = mine.filter((c) => c.answered);
    const timed = answered.filter((c) => c.talk > 0);
    const talk = sum(mine, (c) => c.talk);
    const wrapped = mine.filter((c) => c.wrap !== null);
    const wrap = sum(wrapped, (c) => c.wrap);
    const wrappedTalk = sum(wrapped, (c) => c.talk);
    const login = loginSeconds(sessions.filter((s) => String(s.user_id) === a.id), from, to, now);
    const busy = sum(all, (c) => c.talk) + sum(all, (c) => c.wrap || 0);
    const f = follow ? follow.filter((x) => x.agent_id === a.id) : [];
    const n = (r) => f.filter((x) => x.result === r).length;
    const judged = n("met") + n("late") + n("missed");
    return {
      id: a.id,
      name: a.name,
      role: a.role,
      login,
      calls: mine.length,
      inbound: mine.filter((c) => c.inbound).length,
      outbound: mine.filter((c) => !c.inbound).length,
      answered: answered.length,
      missed: mine.filter((c) => c.inbound && !c.answered).length,
      no_answer: mine.filter((c) => !c.inbound && !c.answered).length,
      talk,
      aht: timed.length ? Math.round(sum(timed, (c) => c.talk) / timed.length) : null,
      voicemail: mine.filter((c) => c.voicemail).length,
      non_call: login ? Math.max(0, login - busy) : null,
      wrap: wrapped.length ? wrap : null,
      wrap_avg: wrapped.length ? Math.round(wrap / wrapped.length) : null,
      wrap_calls: wrapped.length,
      talk_to_wrap: wrap > 0 ? Math.round((wrappedTalk / wrap) * 10) / 10 : null,
      utilisation: login ? Math.round((busy / login) * 100) : null,
      fu_met: judged ? n("met") : null,
      fu_late: judged ? n("late") : null,
      fu_missed: judged ? n("missed") : null,
      fu_pending: follow ? n("pending") : null,
      fu_sla: judged ? Math.round((n("met") / judged) * 100) : null,
    };
  });
  rows.sort(
    (a, b) =>
      (b.utilisation ?? -1) - (a.utilisation ?? -1) || b.answered - a.answered || b.talk - a.talk || a.name.localeCompare(b.name)
  );
  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}

const sum = (list, pick) => list.reduce((acc, x) => acc + pick(x), 0);
