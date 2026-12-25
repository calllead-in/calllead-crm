import { withTiming } from "@/lib/timing";
import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { HIERARCHY_ADMIN_ROLES, getDescendantUserIds } from "@/lib/hierarchy";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { csvCell } from "@/lib/campaignCsv";

export const dynamic = "force-dynamic";

const MANAGER_ROLES = new Set(["supervisor", "team_leader", "team_lead"]);
const HEADERS = ["Visitor name", "Phone", "Email", "Agent", "Date (IST)", "Status", "Messages"];
const SENDER = { visitor: "Visitor", agent: "Agent", bot: "Bot", system: "System" };

const ist = (v) => (v ? new Date(v).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: true }) : "");

// Chat-by-chat CSV for one campaign, same role rules as the call export.
// ?project_id=..&check=1 only says whether the campaign receives website chats.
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
      return NextResponse.json({ error: "Your role cannot download chat data." }, { status: 403 });
    }

    const sp = new URL(req.url).searchParams;
    const projectId = String(sp.get("project_id") || "").trim();
    if (!projectId) return NextResponse.json({ error: "project_id is required." }, { status: 400 });

    const { data: project, error: pErr } = await supabase
      .from("projects").select("id, tenant_id, hide_phone_numbers").eq("id", projectId).maybeSingle();
    if (pErr) return NextResponse.json({ error: safeMsg(pErr) }, { status: 400 });
    if (!project || (role !== "super_admin" && String(project.tenant_id) !== String(profile.tenant_id))) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }
    const tenantId = project.tenant_id;

    if (sp.get("check")) {
      const [settings, chats] = await Promise.all([
        supabase.from("chat_settings").select("project_id").eq("tenant_id", tenantId).maybeSingle(),
        supabase.from("chat_conversations").select("id").eq("tenant_id", tenantId).eq("project_id", projectId).limit(1),
      ]);
      return NextResponse.json({ is_chat: settings.data?.project_id === projectId || Boolean(chats.data?.length) });
    }

    const { data: people, error: profErr } = await supabase
      .from("profiles").select("id, full_name, email, reports_to").eq("tenant_id", tenantId);
    if (profErr) return NextResponse.json({ error: safeMsg(profErr) }, { status: 400 });
    const nameById = new Map((people || []).map((p) => [String(p.id), p.full_name || p.email || ""]));

    let allowed = null; // null = everyone
    if (!isAdmin) {
      allowed = MANAGER_ROLES.has(role)
        ? [...getDescendantUserIds(people || [], profile.id)]
        : [String(profile.id)];
    }

    const from = sp.get("from");
    const to = sp.get("to");
    const { data: chats, error } = await fetchAllRows((a, b) => {
      let q = supabase
        .from("chat_conversations")
        .select("id, visitor_name, visitor_phone, visitor_email, assigned_to, status, started_at")
        .eq("tenant_id", tenantId).eq("project_id", projectId)
        .order("started_at", { ascending: true }).order("id", { ascending: true })
        .range(a, b);
      if (allowed) q = q.in("assigned_to", allowed);
      if (from && !Number.isNaN(Date.parse(from))) q = q.gte("started_at", from);
      if (to && !Number.isNaN(Date.parse(to))) q = q.lte("started_at", to);
      return q;
    });
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });

    const transcript = new Map();
    for (let i = 0; i < chats.length; i += 100) {
      const ids = chats.slice(i, i + 100).map((c) => c.id);
      const res = await fetchAllRows((a, b) =>
        supabase
          .from("chat_messages")
          .select("conversation_id, sender_type, body, created_at")
          .in("conversation_id", ids)
          .order("created_at", { ascending: true }).order("id", { ascending: true })
          .range(a, b)
      );
      if (res.error) return NextResponse.json({ error: safeMsg(res.error) }, { status: 400 });
      for (const m of res.data) {
        const line = `[${ist(m.created_at)}] ${SENDER[m.sender_type] || m.sender_type}: ${m.body}`;
        transcript.set(m.conversation_id, [...(transcript.get(m.conversation_id) || []), line]);
      }
    }

    const rows = chats.map((c) => [
      c.visitor_name,
      project.hide_phone_numbers ? "Hidden" : c.visitor_phone,
      c.visitor_email,
      nameById.get(String(c.assigned_to)) || "",
      ist(c.started_at),
      c.status,
      (transcript.get(c.id) || []).join("\n"),
    ]);
    const lines = [HEADERS, ...rows].map((r) => r.map((v) => csvCell(v ?? "")).join(","));
    return new NextResponse("\uFEFF" + lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="website-chats.csv"`,
        "Cache-Control": "no-store",
        "X-Row-Count": String(rows.length),
      },
    });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Failed to load chat data.") }, { status: 500 });
  }
}

export const GET = withTiming("chat/export", handleGet);
