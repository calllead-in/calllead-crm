import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getMobileCaller } from "@/lib/mobileAuth";
import { resolveLeadScope, applyLeadScope } from "@/lib/leadScope";

export const dynamic = "force-dynamic";

const MAX_MATCHES = 20;
const INACTIVE_CAMPAIGN = new Set(["archived", "deleted", "closed", "inactive"]);

// Same rule as the CRM's phone cleaning: digits only, drop +91 / leading 0 -> last 10 digits.
const last10 = (s) => String(s || "").replace(/\D/g, "").slice(-10);

function maskPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  if (d.length <= 4) return "****";
  return `${"*".repeat(d.length - 4)}${d.slice(-4)}`;
}

const json = (body, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Android app -> server: "who is calling / who did I just call?".
// GET /api/leads/lookup-by-phone?phone=<any format>
// Always scoped to the signed-in user's own tenant and to the leads that user may see in the CRM.
export async function GET(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return json({ error: "Server not configured." }, 500);

    const caller = await getMobileCaller(req, supabase);
    if (caller?.error || !caller?.profile) {
      return json({ error: caller?.error || "Unauthorized" }, caller?.status || 401);
    }
    const { user, profile } = caller;
    const tenantId = profile.tenant_id ? String(profile.tenant_id) : "";
    if (!tenantId) return json({ error: "No company is linked to this account." }, 403);

    const phone = last10(new URL(req.url).searchParams.get("phone"));
    if (phone.length < 10) {
      // Short codes / private numbers can never match a lead.
      return json({ ok: true, phone, match_count: 0, matches: [], quick_create_campaigns: [] });
    }

    const scope = await resolveLeadScope(supabase, user.id, profile.role, tenantId);

    const run = (byColumn) => {
      let q = supabase.from("leads").select("*").eq("tenant_id", tenantId);
      q = byColumn ? q.eq("phone_normalized", phone) : q.like("phone", `%${phone}`);
      q = applyLeadScope(q, scope);
      return q
        .order("last_called_at", { ascending: false, nullsFirst: false })
        .limit(MAX_MATCHES);
    };

    let { data: leads, error } = await run(true);
    if (error && /phone_normalized/i.test(error.message || "")) {
      // Migration not applied yet: slower but correct fallback.
      ({ data: leads, error } = await run(false));
    }
    if (error) return json({ error: error.message }, 400);
    leads = leads || [];

    const projectIds = Array.from(new Set(leads.map((l) => l.project_id).filter(Boolean)));
    const projects = new Map();
    if (projectIds.length) {
      const { data: rows } = await supabase
        .from("projects")
        .select("*")
        .eq("tenant_id", tenantId)
        .in("id", projectIds);
      for (const p of rows || []) projects.set(String(p.id), p);
    }

    const matches = leads.map((l) => {
      const proj = projects.get(String(l.project_id)) || {};
      const hide = Boolean(proj.hide_phone_numbers);
      const name =
        l.full_name || l.name || [l.first_name, l.last_name].filter(Boolean).join(" ") || "";
      return {
        lead_id: l.id,
        name,
        phone: hide ? maskPhone(l.phone) : l.phone,
        phone_masked: hide,
        status: l.status || null,
        disposition: l.disposition || null,
        project_id: l.project_id || null,
        campaign_name: proj.name || null,
        campaign_status: proj.status || null,
        assigned_to_me: String(l.assigned_to || "") === String(user.id),
        last_called_at: l.last_called_at || null,
      };
    });

    // Unknown number: offer the campaigns this user can add a new lead to.
    let quick = [];
    if (matches.length === 0) {
      let pq = supabase.from("projects").select("*").eq("tenant_id", tenantId).limit(50);
      if (!scope.unrestricted) {
        pq = scope.projectIds.length
          ? pq.in("id", scope.projectIds)
          : pq.eq("id", "00000000-0000-0000-0000-000000000000");
      }
      const { data: rows } = await pq;
      quick = (rows || [])
        .filter((p) => !INACTIVE_CAMPAIGN.has(String(p.status || "").toLowerCase()))
        .map((p) => ({ id: p.id, name: p.name || "Campaign" }));
    }

    return json({
      ok: true,
      phone,
      match_count: matches.length,
      matches,
      quick_create_campaigns: quick,
    });
  } catch (err) {
    return json({ error: err?.message || "Lookup failed." }, 500);
  }
}
