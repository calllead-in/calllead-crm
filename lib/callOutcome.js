// Single place that decides whether a call counts as "connected".
// Calls are placed from the agent's own mobile phone, so the app never sees the
// real call log. The disposition the agent picks is the source of truth.

const NOT_CONNECTED_KEYWORDS = [
  "rnr",
  "not reachable",
  "unreachable",
  "busy",
  "switch", // switched off / switch off
  "no answer",
  "not answer",
  "unanswered",
  "ringing",
  "failed",
  "voicemail",
  "voice mail",
  "not picked",
  "not pick",
  "not connected",
  "out of coverage",
  "not responding",
  "disconnected",
];

import { resolveCallResult } from "@/lib/dispositionConfig";

const lower = (v) => String(v || "").trim().toLowerCase();

// Primary disposition name -> configured call result. Filled from the
// dispositions screens so reports that only see the disposition text agree.
const registry = new Map();
export function registerDispositionResults(list) {
  registry.clear();
  for (const d of Array.isArray(list) ? list : []) {
    const r = resolveCallResult(d);
    if (d?.name && r) registry.set(lower(d.name), r);
  }
}

export function isNotConnectedDisposition(disp) {
  const d = lower(disp);
  if (!d || d === "-" || d === "—") return false;
  if (registry.has(d)) return registry.get(d) === "not_connected";
  return NOT_CONNECTED_KEYWORDS.some((k) => d.includes(k));
}

// Value stored in call_logs.status when an agent saves a disposition.
// Pass the disposition object (and secondary) so the configured Call Result wins.
export function callStatusFromDisposition(disp, dispObj, secondaryName) {
  const configured = resolveCallResult(dispObj, secondaryName);
  if (configured) return configured;
  return isNotConnectedDisposition(disp) ? "not_connected" : "connected";
}
