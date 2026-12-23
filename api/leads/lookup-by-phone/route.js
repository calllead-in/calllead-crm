import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getMobileCaller } from "@/lib/mobileAuth";
import { resolveLeadScope } from "@/lib/leadScope";
import { last10, maskPhone, leadDisplayName, findLeadsByPhones } from "@/lib/crmPhone";
 
export const dynamic = "force-dynamic";
const MAX_MATCHES = 20;

const json = (body, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

// GET /api/leads/lookup-by-phone?phone=<any format>
// Strictly the caller's own tenant, only leads they may see. Unknown numbers return an empty
// match list and nothing is stored. Campaigns with hide_phone_numbers return a masked phone.
export async function GET(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return json({ error: "Server not configured." }, 500);

    const caller = await getMobileCaller(req, supabase); // web JWT or phone device token
    if (caller?.error || !caller?.profile) return json({ error: caller?.error || "Unauthorized" }, caller?.status || 401);
    const { user, profile } = caller;
    const tenantId = profile.tenant_id ? String(profile.tenant_id) : "";
    if (!tenantId) return json({ error: "No company is linked to this account." }, 403);

    const phone = last10(new URL(req.url).searchParams.get("phone"));
    const empty = { ok: true, phone, match_count: 0, matches: [], quick_create_campaigns: [] };
    if (phone.length < 10) return json(empty);

    const scope = await resolveLeadScope(supabase, user.id, profile.role, tenantId);
    const { data: found, error } = await findLeadsByPhones(supabase, tenantId, [phone], scope, { limit: MAX_MATCHES });
    if (error) return json({ error: safeMsg(error) }, 400);
    if (!found.length) return json(empty);

    const projectIds = [...new Set(found.map((l) => l.project_id).filter(Boolean))];
    const projects = new Map();
    if (projectIds.length) {
      const { data: rows } = await supabase.from("projects").select("*").eq("tenant_id", tenantId).in("id", projectIds);
      for (const p of rows || []) projects.set(String(p.id), p);
    }

    const matches = found.map((l) => {
      const proj = projects.get(String(l.project_id)) || {};
      const hide = Boolean(proj.hide_phone_numbers);
      return {
        lead_id: l.id,
        name: leadDisplayName(l),
        phone: hide ? maskPhone(l.phone) : l.phone,
        phone_masked: hide,
        status: l.status || null,
        disposition: l.disposition || null,
        project_id: l.project_id || null,
        campaign_name: proj.name || null,
        campaign_status: proj.status || null,
        hide_phone_numbers: hide,
        assigned_to_me: String(l.assigned_to || "") === String(user.id),
        last_called_at: l.last_called_at || null,
      };
    });

    return json({ ok: true, phone, match_count: matches.length, matches, quick_create_campaigns: [] });
  } catch (err) {
    return json({ error: safeMsg(err, "Lookup failed.") }, 500);
  }
}
