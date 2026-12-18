// Shared call rules (used by the server and the CSV builders).
// A call can be stored twice: the dialer's record (disposition, notes) and the phone's own record
// (real talk time). They are merged into ONE call when they start within 3 minutes of each other.
// Talk time priority: Android app first, otherwise the call log duration.

const MERGE_WINDOW_MS = 180 * 1000;

export const isAndroidCall = (c) => c?.source === "android_app" || Boolean(c?.android_call_id);
const ts = (c) => new Date(c.started_at || c.created_at).getTime();

export function mergeCalls(group) {
  const webs = group.filter((c) => !isAndroidCall(c));
  const droids = group.filter(isAndroidCall);
  const used = new Set();
  const out = [];
  for (const d of droids) {
    let best = null;
    let bestGap = Infinity;
    for (const w of webs) {
      if (used.has(w.id)) continue;
      const gap = Math.abs(ts(w) - ts(d));
      if (gap <= MERGE_WINDOW_MS && gap < bestGap) { best = w; bestGap = gap; }
    }
    if (best) {
      used.add(best.id);
      out.push({
        ...best,
        talk_seconds: Number(d.duration_seconds) || 0,
        talk_source: "Android app",
        source_label: "Web dialer + Android app",
        call_status: d.call_status || best.call_status,
        call_outcome: d.call_outcome || best.call_outcome,
        ended_at: best.ended_at || d.ended_at,
        android_call_id: d.android_call_id,
      });
    } else {
      out.push({ ...d, talk_seconds: Number(d.duration_seconds) || 0, talk_source: "Android app", source_label: "Android app" });
    }
  }
  for (const w of webs) {
    if (!used.has(w.id)) out.push({ ...w, talk_seconds: Number(w.duration_seconds) || 0, talk_source: "Call log", source_label: "Web dialer" });
  }
  return out.sort((a, b) => ts(a) - ts(b));
}

export function isConnectedCall(c) {
  const talk = Number(c?.talk_seconds) || 0;
  return c?.call_status === "connected" || /connected$/.test(String(c?.call_outcome || "")) || talk > 0;
}

// One customer's call summary from all of their call records.
export function summarizeCalls(calls) {
  const merged = mergeCalls(calls || []);
  if (!merged.length) return null;
  const last = merged[merged.length - 1];
  const withNotes = [...merged].reverse().find((c) => String(c.notes || "").trim());
  const withDisp = [...merged].reverse().find((c) => String(c.disposition || c.disposition_name || "").trim());
  const connected = merged.filter(isConnectedCall).length;
  const talkTotal = merged.reduce((a, c) => a + (Math.round(Number(c.talk_seconds)) || 0), 0);
  return {
    attempts: merged.length,
    connected,
    not_connected: merged.length - connected,
    talk_total: talkTotal,
    talk_avg: connected ? Math.round(talkTotal / connected) : 0,
    first_call_at: merged[0].started_at || merged[0].created_at || null,
    last_call_at: last.started_at || last.created_at || null,
    last_talk: Math.round(Number(last.talk_seconds)) || 0,
    last_agent_id: last.agent_id || null,
    last_disposition: withDisp ? withDisp.disposition || withDisp.disposition_name : "",
    last_notes: withNotes ? String(withNotes.notes).trim() : "",
    last_notes_at: withNotes ? withNotes.started_at || withNotes.created_at : null,
  };
}

// Server helper: call summaries for a list of lead ids ({ [leadId]: summary }).
export async function fetchCallStats(supabase, leadIds) {
  const ids = [...new Set((leadIds || []).filter(Boolean))];
  const byLead = new Map();
  const chunks = [];
  for (let i = 0; i < ids.length; i += 150) chunks.push(ids.slice(i, i + 150));
  await Promise.all(
    chunks.map(async (chunk) => {
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("call_logs")
          .select("id, lead_id, agent_id, source, android_call_id, call_status, call_outcome, duration_seconds, started_at, created_at, disposition, disposition_name, notes")
          .in("lead_id", chunk)
          .order("lead_id", { ascending: true })
          .order("started_at", { ascending: true })
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (error) throw new Error(error.message);
        for (const r of data || []) {
          if (!byLead.has(r.lead_id)) byLead.set(r.lead_id, []);
          byLead.get(r.lead_id).push(r);
        }
        if (!data || data.length < 1000) break;
      }
    })
  );
  const out = {};
  for (const [leadId, calls] of byLead) out[leadId] = summarizeCalls(calls);
  return out;
}
