// Which leads a signed-in user may see. Mirrors the rules in app/api/leads/route.js so mobile
// endpoints (phone lookup, recording sync) never show more than the CRM itself would:
//   Tenant admin / admin / super admin  -> every lead of the tenant
//   Supervisor / Team leader            -> own + team leads, plus unassigned leads of their campaigns
//   Agent / telecaller                  -> own leads, plus unassigned leads of their campaigns
import { GLOBAL_STAFF_ROLES } from "@/lib/accessControl";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const normRole = (r) => String(r || "").trim().toLowerCase();
const isAdmin = (r) => ["super_admin", "tenant_admin", "admin"].includes(normRole(r));
const isManager = (r) => ["supervisor", "sv", "team_leader", "team_lead", "tl"].includes(normRole(r));

export async function teamUserIds(supabase, rootId, tenantId) {
  return descendantIds(supabase, rootId, tenantId);
}

async function descendantIds(supabase, rootId, tenantId) {
  const found = new Set();
  const seen = new Set([rootId]);
  let frontier = [rootId];
  while (frontier.length) {
    let q = supabase.from("profiles").select("id").in("reports_to", frontier);
    if (tenantId) q = q.eq("tenant_id", tenantId);
    const { data, error } = await q;
    if (error || !data?.length) break;
    const next = [];
    for (const r of data) {
      if (r?.id && !seen.has(r.id)) {
        seen.add(r.id);
        found.add(r.id);
        next.push(r.id);
      }
    }
    frontier = next;
  }
  return Array.from(found);
}

async function memberProjectIds(supabase, userIds, tenantId) {
  const ids = userIds.filter((x) => UUID_RE.test(String(x)));
  if (!ids.length) return [];
  let q = supabase.from("campaign_members").select("project_id").in("user_id", ids);
  if (tenantId) q = q.eq("tenant_id", tenantId);
  const { data, error } = await q;
  if (error) return [];
  return Array.from(new Set((data || []).map((r) => r?.project_id).filter(Boolean)));
}

async function workedProjectIds(supabase, userIds, tenantId) {
  const ids = userIds.filter((x) => UUID_RE.test(String(x)));
  if (!ids.length) return [];
  let q = supabase
    .from("leads")
    .select("project_id")
    .in("assigned_to", ids)
    .not("project_id", "is", null)
    .limit(1000);
  if (tenantId) q = q.eq("tenant_id", tenantId);
  const { data, error } = await q;
  if (error) return [];
  return Array.from(new Set((data || []).map((r) => r?.project_id).filter(Boolean)));
}

export async function resolveLeadScope(supabase, userId, role, tenantId) {
  if (isAdmin(role) || GLOBAL_STAFF_ROLES.has(normRole(role))) {
    return { unrestricted: true, userIds: [], projectIds: [] };
  }
  const userIds = isManager(role)
    ? [userId, ...(await descendantIds(supabase, userId, tenantId))]
    : [userId];
  const [m, w] = await Promise.all([
    memberProjectIds(supabase, userIds, tenantId),
    workedProjectIds(supabase, userIds, tenantId),
  ]);
  return {
    unrestricted: false,
    userIds: userIds.filter((x) => UUID_RE.test(String(x))),
    projectIds: Array.from(new Set([...m, ...w])).filter((x) => UUID_RE.test(String(x))),
  };
}

/** Adds the visibility filter to a Supabase query on `leads`. */
export function applyLeadScope(query, scope) {
  if (scope.unrestricted) return query;
  const clauses = [];
  if (scope.userIds.length) clauses.push(`assigned_to.in.(${scope.userIds.join(",")})`);
  if (scope.projectIds.length) {
    clauses.push(`and(assigned_to.is.null,project_id.in.(${scope.projectIds.join(",")}))`);
  }
  return clauses.length
    ? query.or(clauses.join(","))
    : query.eq("assigned_to", "00000000-0000-0000-0000-000000000000"); // nothing visible
}
