"use client";
// Remembers which phone call (android_call_id) the agent opened a lead for from the incoming-call card,
// so saving the customer record links to that exact call log row instead of creating a duplicate.
let current = null;
const MAX_AGE_MS = 6 * 3600e3;

export function setIncomingCallContext(leadId, androidCallId) {
  current = leadId && androidCallId ? { leadId: String(leadId), androidCallId: String(androidCallId), at: Date.now() } : null;
}
export function peekIncomingCallId(leadId) {
  if (!current || current.leadId !== String(leadId || "")) return "";
  if (Date.now() - current.at > MAX_AGE_MS) { current = null; return ""; }
  return current.androidCallId;
}
export function clearIncomingCallContext() {
  current = null;
}
