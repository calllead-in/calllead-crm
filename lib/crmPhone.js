// Shared CRM phone helpers for the mobile / device endpoints.
// Rule: a phone number is only ever matched against leads of the caller's OWN tenant,
// and only leads that caller may see (see lib/leadScope.js). Unknown numbers are never stored.
import { applyLeadScope } from "@/lib/leadScope";

export const last10 = (s) => String(s || "").replace(/\D/g, "").slice(-10);

export function maskPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  if (d.length <= 4) return "****";
  return `${"*".repeat(d.length - 4)}${d.slice(-4)}`;
}

export const leadDisplayName = (l) =>
  l?.full_name || l?.name || l?.customer_name || "";

/** Best lead when one number matches several leads: campaign hint > mine > most recently called. */
export function pickBestLead(leads, { projectId, agentId } = {}) {
  if (!leads?.length) return null;
  const score = (l) =>
    (projectId && String(l.project_id) === String(projectId) ? 4 : 0) +
    (agentId && String(l.assigned_to || "") === String(agentId) ? 2 : 0);
  return [...leads].sort((a, b) => {
    const d = score(b) - score(a);
    if (d) return d;
    return new Date(b.last_called_at || 0) - new Date(a.last_called_at || 0);
  })[0];
}

/**
 * Leads of `tenantId` (visible to `scope`) whose primary or extra phone matches any of `phones`
 * (10-digit strings). Never crosses tenants.
 */
export async function findLeadsByPhones(supabase, tenantId, phones, scope, { limit = 1000 } = {}) {
  const list = Array.from(new Set((phones || []).map(last10).filter((p) => p.length === 10)));
  if (!tenantId || !list.length) return { data: [], error: null };
  const joined = list.join(",");
  const run = (withExtra) => {
    let q = supabase.from("leads").select("*").eq("tenant_id", String(tenantId));
    q = withExtra
      ? q.or(`phone_normalized.in.(${joined}),phones_normalized.ov.{${joined}}`)
      : q.in("phone_normalized", list);
    return applyLeadScope(q, scope)
      .order("last_called_at", { ascending: false, nullsFirst: false })
      .limit(limit);
  };
  let res = await run(true);
  if (res.error && /phones_normalized/i.test(res.error.message || "")) res = await run(false);
  return { data: res.data || [], error: res.error || null };
}

/** All 10-digit numbers a lead answers to. */
export const leadPhones = (l) =>
  Array.from(new Set([l?.phone_normalized, ...(l?.phones_normalized || [])].map(last10).filter((p) => p.length === 10)));
