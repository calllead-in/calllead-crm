import { withTiming } from "@/lib/timing";
import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { HIERARCHY_ADMIN_ROLES, getDescendantUserIds } from "@/lib/hierarchy";

export const dynamic = "force-dynamic";

const PAGE_MAX = 1000;
const MANAGER_ROLES = new Set(["supervisor", "team_leader"]);

// Call-by-call export feed for ONE campaign. One row per call_logs record, newest data included,
// grouped by customer (lead) and in call order. Role-scoped:
//   admin roles: every call in the campaign; supervisor / team leader: own + team's calls; agent: own calls.
// Query: project_id (required), page, page_size, from, to (ISO), agent (profile id, optional).
async function handleGet(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return NextResponse.json({ error: "Supabase server client not configured." }, { status: 500 });
    const caller = await getCallerProfile(req, supabase);
    if (caller?.error || !caller?.profile) {
      return NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 });
    }
    const { profile } = caller;
    const role = String(profile.role || "").trim().toLowerCase();
    const isAdmin = HIERARCHY_ADMIN_ROLES.has(role);
    if (!isAdmin && !MANAGER_ROLES.has(role) && role !== "agent") {
      return NextResponse.json({ error: "Your role cannot download call data." }, { status: 403 });
    }

    const sp = new URL(req.url).searchParams;
    const projectId = String(sp.get("project_id") || "").trim();
    if (!projectId) return NextResponse.json({ error: "project_id is required." }, { status: 400 });
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const size = Math.min(PAGE_MAX, Math.max(1, Number(sp.get("page_size")) || PAGE_MAX));

    const { data: project, error: pErr } = await supabase
      .from("projects")
      .select("id, name, tenant_id, hide_phone_numbers")
      .eq("id", projectId)
      .maybeSingle();
    if (pErr) return NextResponse.json({ error: safeMsg(pErr) }, { status: 400 });
    if (!project) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    if (role !== "super_admin" && String(project.tenant_id) !== String(profile.tenant_id)) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }
    const tenantId = project.tenant_id;

    const { data: people, error: profErr } = await supabase
      .from("profiles")
      .select("id, full_name, user_id, email, role, reports_to")
      .eq("tenant_id", tenantId);
    if (profErr) return NextResponse.json({ error: safeMsg(profErr) }, { status: 400 });
    const personById = new Map((people || []).map((p) => [String(p.id), p]));

    let allowed = null; // null = everyone
    if (!isAdmin) {
      allowed = MANAGER_ROLES.has(role)
        ? [...getDescendantUserIds(people || [], profile.id)]
        : [String(profile.id)];
    }

    let q = supabase
      .from("call_logs")
      .select(
        "id, lead_id, agent_id, external_call_id, android_call_id, source, provider, direction, call_direction, call_state, call_status, call_outcome, status, duration_seconds, started_at, ended_at, created_at, disposition, disposition_name, notes, follow_up_at, phone, recording_url, call_custom_data, custom_fields, form_responses",
        { count: page === 1 ? "exact" : undefined }
      )
      .eq("tenant_id", tenantId)
      .eq("project_id", projectId)
      .order("lead_id", { ascending: true })
      .order("started_at", { ascending: true })
      .order("id", { ascending: true })
      .range((page - 1) * size, page * size - 1);
    if (allowed) q = q.in("agent_id", allowed);
    const agent = String(sp.get("agent") || "").trim();
    if (agent) q = q.eq("agent_id", agent);
    const from = sp.get("from");
    const to = sp.get("to");
    if (from && !Number.isNaN(Date.parse(from))) q = q.gte("started_at", from);
    if (to && !Number.isNaN(Date.parse(to))) q = q.lte("started_at", to);

    const { data: calls, count, error } = await q;
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });

    // Customer details for the calls on this page.
    const leadIds = [...new Set((calls || []).map((c) => c.lead_id).filter(Boolean))];
    const leads = {};
    for (let i = 0; i < leadIds.length; i += 200) {
      const { data: ls, error: lErr } = await supabase
        .from("leads")
        .select("*")
        .in("id", leadIds.slice(i, i + 200));
      if (lErr) return NextResponse.json({ error: safeMsg(lErr) }, { status: 400 });
      for (const l of ls || []) {
        leads[l.id] = {
          id: l.id,
          name: l.full_name || l.name || [l.first_name, l.last_name].filter(Boolean).join(" ") || "",
          phone: l.phone || "",
          email: l.email || "",
          source: l.source || "",
          status: l.status || "",
          disposition: l.disposition || "",
          assigned_to: l.assigned_to || null,
          created_at: l.created_at || null,
          amount: l.amount ?? null,
          remark: l.remark ?? l.notes ?? null,
          serial_number: l.serial_number ?? null,
          secondary_disposition: l.secondary_disposition || l.sub_disposition || null,
          custom_fields: l.custom_fields && typeof l.custom_fields === "object" ? l.custom_fields : {},
        };
      }
    }

    const hide = Boolean(project.hide_phone_numbers);
    if (hide) {
      for (const l of Object.values(leads)) l.phone = "Hidden";
    }

    const people_out = {};
    const addPerson = (id) => {
      const p = id ? personById.get(String(id)) : null;
      if (!p) return;
      const boss = p.reports_to ? personById.get(String(p.reports_to)) : null;
      people_out[p.id] = {
        name: p.full_name || p.email || "",
        user_id: p.user_id || "",
        role: p.role || "",
        reports_to_name: boss ? boss.full_name || boss.email || "" : "",
      };
    };
    for (const c of calls || []) addPerson(c.agent_id);
    for (const l of Object.values(leads)) addPerson(l.assigned_to);

    const rows = (calls || []).map((c) => ({
      ...c,
      phone: hide ? "Hidden" : c.phone || "",
      recording_url: hide ? null : c.recording_url || null,
    }));

    return NextResponse.json({
      ok: true,
      calls: rows,
      leads,
      people: people_out,
      total: count ?? null,
      page,
      page_size: size,
      campaign: { id: project.id, name: project.name },
    });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Failed to load call data.") }, { status: 500 });
  }
}

export const GET = withTiming("calls/export", handleGet);
