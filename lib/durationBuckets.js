// Agent call-duration report maths (pure functions, no React).
// A "call" here is a CONNECTED call (talk time > 0). Calls nobody answered have no talk time and are not part of
// AHT or of the duration buckets. Talk time is the merged-call talk time (Android first, gateway answered time,
// then log duration), so each real call is counted once.

export const BUCKETS = [
  { key: "b0_30", label: "0-30s", min: 0, max: 30, color: "#94a3b8" },
  { key: "b30_60", label: "30-60s", min: 30, max: 60, color: "#38bdf8" },
  { key: "b1_3", label: "1-3m", min: 60, max: 180, color: "#22c55e" },
  { key: "b3_5", label: "3-5m", min: 180, max: 300, color: "#eab308" },
  { key: "b5_10", label: "5-10m", min: 300, max: 600, color: "#f97316" },
  { key: "b10_15", label: "10-15m", min: 600, max: 900, color: "#ef4444" },
  { key: "b15p", label: "15m+", min: 900, max: Infinity, color: "#7c3aed" },
];

export function bucketOf(seconds) {
  const s = Number(seconds) || 0;
  if (s <= 0) return null;
  return BUCKETS.find((b) => s >= b.min && s < b.max) || null;
}

export function fmtTalk(sec) {
  const t = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

// calls: [{ user_id, duration_seconds }], agents: [{ id, name, role }]
// Returns { rows, team } ; rows sorted by calls (most first). Agents with no connected call are kept (0 calls).
export function buildDurationReport(calls, agents) {
  const map = new Map();
  for (const a of agents || []) {
    if (!a?.id) continue;
    const buckets = {};
    BUCKETS.forEach((b) => (buckets[b.key] = 0));
    map.set(String(a.id), { id: String(a.id), name: a.name || String(a.id), role: a.role || "", calls: 0, talk: 0, buckets });
  }
  for (const c of calls || []) {
    const row = map.get(String(c.user_id || ""));
    if (!row) continue;
    const b = bucketOf(c.duration_seconds);
    if (!b) continue;
    row.calls += 1;
    row.talk += Math.round(Number(c.duration_seconds) || 0);
    row.buckets[b.key] += 1;
  }
  const rows = Array.from(map.values());
  const totalCalls = rows.reduce((a, r) => a + r.calls, 0);
  const totalTalk = rows.reduce((a, r) => a + r.talk, 0);
  const teamAht = totalCalls ? Math.round(totalTalk / totalCalls) : 0;
  for (const r of rows) {
    r.aht = r.calls ? Math.round(r.talk / r.calls) : 0;
    r.diff = r.calls && teamAht ? (r.aht - teamAht) / teamAht : 0; // + = slower than team
    r.flag = !r.calls || !teamAht ? "none" : r.diff > 0.05 ? "above" : r.diff < -0.05 ? "below" : "near";
  }
  rows.sort((a, b) => b.calls - a.calls || a.name.localeCompare(b.name));
  return { rows, team: { calls: totalCalls, talk: totalTalk, aht: teamAht } };
}
