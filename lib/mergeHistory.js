// Display only: joins an agent's disposition with the Android record of the same call (same lead, close in time).
// Nothing in the database is changed or deleted.
const BEFORE_MS = 2 * 60_000; // disposition saved up to 2 min before the call starts
const AFTER_MS = 5 * 60_000; //  or up to 5 min after the call ends

const isCall = (e) => e.source === "android_app" || String(e.id).startsWith("android-");
const seconds = (d) => String(d || "").split(":").reduce((t, n) => t * 60 + (Number(n) || 0), 0);
const AUTO = new Set(["Incoming call", "Outgoing call", "Outgoing – Not connected"]);
const empty = (v) => !v || v === "—";

export function mergeCallHistory(list) {
  const items = (list || []).map((e) => ({ e, t: Date.parse(e.timestamp) }));
  const pairs = [];
  for (const c of items.filter((x) => isCall(x.e) && x.t)) {
    const end = c.t + seconds(c.e.duration) * 1000;
    for (const d of items.filter((x) => !isCall(x.e) && x.t)) {
      if (d.t < c.t - BEFORE_MS || d.t > end + AFTER_MS) continue;
      const gap = d.t < c.t ? c.t - d.t : d.t > end ? d.t - end : 0;
      pairs.push({ c, d, gap, fromStart: Math.abs(d.t - c.t) });
    }
  }
  // closest pairs first; every call and every disposition is used only once
  pairs.sort((a, b) => a.gap - b.gap || a.fromStart - b.fromStart);
  const used = new Set();
  const merged = new Map();
  for (const { c, d } of pairs) {
    if (used.has(c) || used.has(d)) continue;
    used.add(c);
    used.add(d);
    const call = c.e;
    const disp = d.e;
    // a disposition typed in the phone app is kept if the laptop entry has none
    const fromPhone = empty(disp.disposition) && !AUTO.has(call.disposition);
    merged.set(c, {
      ...call,
      disposition: fromPhone || empty(disp.disposition) ? call.disposition : disp.disposition,
      secondaryDisposition: disp.secondaryDisposition || call.secondaryDisposition || "",
      comment: empty(disp.comment) ? call.comment : disp.comment,
      details: disp.details || call.details || "",
    });
  }
  return items
    .filter((x) => !(used.has(x) && !isCall(x.e)))
    .map((x) => ({ row: merged.get(x) || x.e, t: x.t || 0 }))
    .sort((a, b) => b.t - a.t)
    .map((x) => x.row);
}

// Use this when SAVING: the stored records, never the merged view.
export function historyForSave(lead, fallback) {
  const cf = lead?.custom_fields || {};
  const raw = [lead?.call_history, cf.call_history].find((h) => Array.isArray(h) && h.length);
  return raw || fallback;
}
