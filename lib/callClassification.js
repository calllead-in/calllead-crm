// Single source of truth for the two call-log fields shown everywhere (server + client safe, no React).
//   call_direction : incoming | outgoing | missed | outbound   (outbound = campaign / telephony-provider call)
//   call_status    : connected | not_connected | dropped
// Raw Android call-log states, telephony webhooks and agent dispositions are all mapped here.

export const CALL_DIRECTIONS = ["incoming", "outgoing", "missed", "outbound"];
export const CALL_STATUSES = ["connected", "not_connected", "dropped"];
// 0 = never guess "dropped" from a short duration. Android's call log has no dropped state, so an unanswered
// outgoing call is NOT CONNECTED. "dropped" is only used when a telephony provider / the app says so explicitly.
export const DROPPED_MAX_SECONDS = 0;

const low = (v) => String(v ?? "").trim().toLowerCase();
const key = (v) => low(v).replace(/[\s-]+/g, "_");
const NOT_CONNECTED_RAW = new Set([
  "not_connected", "missed", "failed", "busy", "no_answer", "unanswered", "rejected", "rnr", "voicemail",
]);
const CONNECTED_RAW = new Set(["connected", "completed", "answered", "ended"]);

export function normalizeCallDirection({ call_direction, direction, call_outcome, status } = {}) {
  const explicit = key(call_direction);
  if (CALL_DIRECTIONS.includes(explicit)) return explicit;
  const out = low(call_outcome);
  const dir = low(direction);
  if (out === "incoming_missed" || dir === "missed" || low(status) === "missed") return "missed";
  if (out.startsWith("incoming") || dir === "inbound" || dir === "incoming") return "incoming";
  if (out.startsWith("outgoing") || dir === "outgoing") return "outgoing";
  return "outbound";
}

export function normalizeCallStatus({ call_status, status, call_outcome, duration_seconds } = {}) {
  const explicit = key(call_status);
  if (CALL_STATUSES.includes(explicit)) return explicit;
  const raw = key(status);
  const out = low(call_outcome);
  const dur = Math.max(0, Number(duration_seconds) || 0);
  if (/drop|abandon/.test(raw)) return "dropped";
  if (out === "incoming_missed" || out === "outgoing_not_connected" || NOT_CONNECTED_RAW.has(raw)) return "not_connected";
  const phoneReportedConnected = out.endsWith("_connected");
  if (phoneReportedConnected) return dur > 0 && dur <= DROPPED_MAX_SECONDS ? "dropped" : "connected";
  if (CONNECTED_RAW.has(raw) || dur > 0) return "connected";
  return "not_connected";
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
