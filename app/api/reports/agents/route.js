import { withTiming } from "@/lib/timing";
import { NextResponse } from "next/server";
import { safeMsg } from "@/lib/apiError";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { HIERARCHY_ADMIN_ROLES, getDescendantUserIds } from "@/lib/hierarchy";
import { GLOBAL_STAFF_ROLES, hasPermission } from "@/lib/accessControl";
import { csvCell } from "@/lib/campaignCsv";
import { buildAgentRows } from "@/lib/agentReport";
import { loadAgentReportData } from "@/lib/agentReportData.server";

export const dynamic = "force-dynamic";

const MAX_RANGE_MS = 32 * 24 * 60 * 60 * 1000;
const UUID_RE = /^[0-9a-f-]{36}$/i;

const hms = (s) =>
  s === null ? "" : [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
const CSV = [
  ["Rank", "rank"], ["Agent", "name"], ["Role", "role"], ["Login duration", "login", hms], ["Calls", "calls"],
  ["Inbound", "inbound"], ["Outbound", "outbound"], ["Answered", "answered"], ["Missed inbound", "missed"],
  ["Outbound not answered", "no_answer"], ["Talk time", "talk", hms], ["AHT", "aht", hms], ["Voicemail", "voicemail"],
  ["Non-call time", "non_call", hms], ["Wrap time", "wrap", hms], ["Avg wrap", "wrap_avg", hms],
  ["Calls with wrap measured", "wrap_calls"], ["Talk to wrap ratio", "talk_to_wrap"], ["Utilisation %", "utilisation"],
  ["Follow-ups on time", "fu_met"], ["Follow-ups late", "fu_late"], ["Follow-ups missed", "fu_missed"],
  ["Follow-ups pending", "fu_pending"], ["Follow-ups on time %", "fu_sla"],
];

async function handleGet(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return NextResponse.json({ error: "Supabase server client not configured." }, { status: 500 });
    const caller = await getCallerProfile(req, supabase);
    if (caller.error || !caller.profile) {
      return NextResponse.json({ error: caller.error || "Unauthorized" }, { status: caller.status || 401 });
    }

    const me = caller.profile;
    const role = String(me.role || "").trim().toLowerCase();
    const sp = new URL(req.url).searchParams;
    const isStaff = role === "super_admin" || GLOBAL_STAFF_ROLES.has(role);
    const tenantId = String((isStaff && sp.get("tenant_id")) || me.tenant_id || "").trim();
    if (!tenantId) return NextResponse.json({ error: "Choose a company to see agent reports." }, { status: 400 });

    const wantsCsv = sp.get("format") === "csv";
    if (wantsCsv && GLOBAL_STAFF_ROLES.has(role) && !hasPermission(me, "download_data")) {
      return NextResponse.json({ error: "Downloading customer data is not enabled for your role." }, { status: 403 });
    }

    const from = new Date(sp.get("start") || "").getTime();
    const to = new Date(sp.get("end") || "").getTime();
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from > MAX_RANGE_MS) {
      return NextResponse.json({ error: "Choose a date range of up to 1 month." }, { status: 400 });
    }
    const userId = UUID_RE.test(sp.get("user_id") || "") ? sp.get("user_id") : "";
    const campaignId = UUID_RE.test(sp.get("project_id") || "") ? sp.get("project_id") : "";
    const iso = (ms) => new Date(ms).toISOString();

    const { data: profiles, error: pErr } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, reports_to")
      .eq("tenant_id", tenantId)
      .limit(2000);
    if (pErr) return NextResponse.json({ error: safeMsg(pErr) }, { status: 400 });

    // Admins see the whole company, agents see themselves, others see themselves and everyone below them.
    const allowed =
      HIERARCHY_ADMIN_ROLES.has(role) || isStaff
        ? null
        : role === "agent"
          ? new Set([String(me.id)])
          : getDescendantUserIds(profiles, me.id);
    const agents = (profiles || [])
      .filter((p) => !HIERARCHY_ADMIN_ROLES.has(p.role) && !GLOBAL_STAFF_ROLES.has(p.role))
      .filter((p) => (!allowed || allowed.has(String(p.id))) && (!userId || String(p.id) === userId))
      .map((p) => ({ id: String(p.id), name: p.full_name || p.email || String(p.id), role: p.role || "" }));
    const data = await loadAgentReportData(supabase, { tenantId, ids: agents.map((a) => a.id), from, to, campaignId });
    if (data.error) return NextResponse.json({ error: safeMsg(data.error) }, { status: 400 });
    const rows = buildAgentRows({ ...data, agents, from, to, campaignId });

    if (wantsCsv) {
      const lines = [CSV.map(([h]) => csvCell(h)).join(",")].concat(
        rows.map((r) => CSV.map(([, k, f]) => csvCell(f ? f(r[k]) : r[k])).join(","))
      );
      return new NextResponse("\uFEFF" + lines.join("\r\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="agent-report.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return NextResponse.json({ rows, follow_ups_ready: data.followUps !== null });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err) }, { status: 500 });
  }
}

export const GET = withTiming("reports/agents", handleGet);
