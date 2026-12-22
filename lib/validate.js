/** Returns an error message for an oversized or malformed call payload, else "". */
export function callInputError(b) {
  const limits = { status: 40, disposition: 120, notes: 4000, call_id: 128, external_call_id: 128, provider: 40 };
  for (const [k, max] of Object.entries(limits)) {
    const v = b?.[k];
    if (v != null && (typeof v === "object" || String(v).length > max)) return `${k} is invalid or longer than ${max} characters.`;
  }
  const d = b?.duration_seconds ?? b?.duration;
  if (d != null && !(Number(d) >= 0 && Number(d) <= 86400)) return "duration must be 0 to 86400 seconds.";
  for (const k of ["follow_up_at", "started_at", "ended_at"]) {
    if (b?.[k] && Number.isNaN(Date.parse(b[k]))) return `${k} is not a valid date.`;
  }
  const cf = b?.custom_fields;
  if (cf != null && (typeof cf !== "object" || Array.isArray(cf) || JSON.stringify(cf).length > 20000)) return "custom_fields is invalid or too large.";
  return "";
}
