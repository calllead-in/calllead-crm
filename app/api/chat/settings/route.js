import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import crypto from "crypto";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { seedNewCampaignDefaults } from "@/app/api/call-config/route";
import { addAllEligible } from "@/lib/chatAgentsAdmin.server";
import { recordAdminActivity } from "@/lib/activityTracker";

export const dynamic = "force-dynamic";

// Company admins manage chat. Super admin may act for a company by sending tenant_id.
const MANAGE_ROLES = new Set(["tenant_admin", "admin", "super_admin"]);
const CHAT_CAMPAIGN_NAME = "Website Chat";

const norm = (v) => String(v || "").trim().toLowerCase();
const HEX = /^#[0-9a-f]{6}$/i;

function friendly(error) {
  const m = String(error?.message || "");
  if (/reply_timeout_seconds|max_open_chats|eligible_roles/.test(m)) return "Run supabase/migrations/20261222_01_chat_agents.sql in Supabase first.";
  if (/does not exist|schema cache/i.test(m)) return "Run supabase/migrations/20261220_01_chat_foundation.sql in Supabase first.";
  return m || "Request failed.";
}

const clampInt = (v, lo, hi, dflt) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};
const CHAT_ROLES = ["agent", "team_leader", "team_lead", "supervisor", "manager"];
function cleanRoles(list) {
  const set = new Set((Array.isArray(list) ? list : []).map(norm).filter((r) => CHAT_ROLES.includes(r)));
  if (set.has("team_leader") || set.has("team_lead")) { set.add("team_leader"); set.add("team_lead"); }
  if (!set.size) set.add("agent");
  return [...set];
}

function cleanDomains(list) {
  const arr = Array.isArray(list) ? list : String(list || "").split(/[\s,]+/);
  const out = [];
  for (const raw of arr) {
    const d = String(raw || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
    if (d && /^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?$|^localhost(:\d+)?$/.test(d) && !out.includes(d)) out.push(d);
  }
  return out.slice(0, 20);
}

async function auth(req, bodyTenantId) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return { error: NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 }) };
  }
  const role = norm(caller.profile.role);
  if (!MANAGE_ROLES.has(role)) {
    return { error: NextResponse.json({ error: "Only the company admin can manage chat." }, { status: 403 }) };
  }
  const tenantId = role === "super_admin" ? bodyTenantId || caller.profile.tenant_id : caller.profile.tenant_id;
  if (!tenantId) return { error: NextResponse.json({ error: "Choose a company first." }, { status: 400 }) };
  return { supabase, caller, tenantId };
}

async function readState(supabase, tenantId) {
  const { data: settings, error } = await supabase.from("chat_settings").select("*").eq("tenant_id", tenantId).maybeSingle();
  if (error) return { error };
  let campaign = null;
  if (settings?.project_id) {
    const { data } = await supabase.from("projects").select("id, name, status").eq("id", settings.project_id).maybeSingle();
    campaign = data || null;
  }
  const { count } = await supabase.from("chat_faqs").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("is_active", true);
  return { settings, campaign, faq_count: count || 0 };
}

// Creates the default chat campaign (with the standard statuses / dispositions) when it does not exist yet.
async function ensureChatCampaign(supabase, tenantId, actor) {
  const { data: existing } = await supabase
    .from("chat_settings").select("project_id").eq("tenant_id", tenantId).maybeSingle();
  if (existing?.project_id) {
    const { data: p } = await supabase.from("projects").select("id, status").eq("id", existing.project_id).maybeSingle();
    if (p) {
      if (p.status !== "active") await supabase.from("projects").update({ status: "active" }).eq("id", p.id);
      return p.id;
    }
  }
  const { data: project, error } = await supabase
    .from("projects")
    .insert({
      tenant_id: tenantId,
      name: CHAT_CAMPAIGN_NAME,
      description: "Created automatically for website chat leads. Every chat conversation is linked to this campaign.",
      status: "active",
      created_by: actor.id,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  await supabase.from("campaign_members").upsert(
    { user_id: actor.id, tenant_id: tenantId, project_id: project.id, campaign_id: project.id },
    { onConflict: "project_id,user_id" }
  ).then(() => {}, () => {});
  try {
    await seedNewCampaignDefaults({ supabase, tenantId, projectId: project.id, createdBy: actor.id });
  } catch {
    // the campaign still works; the admin can set statuses / dispositions in Campaign Settings
  }
  return project.id;
}

export async function GET(req) {
  const a = await auth(req, new URL(req.url).searchParams.get("tenant_id"));
  if (a.error) return a.error;
  const st = await readState(a.supabase, a.tenantId);
  if (st.error) return NextResponse.json({ error: friendly(st.error) }, { status: 400 });
  return NextResponse.json({ ok: true, ...st });
}

export async function PATCH(req) {
  const body = await req.json().catch(() => ({}));
  const a = await auth(req, body.tenant_id);
  if (a.error) return a.error;
  const { supabase, caller, tenantId } = a;

  const { data: current, error: curErr } = await supabase.from("chat_settings").select("*").eq("tenant_id", tenantId).maybeSingle();
  if (curErr) return NextResponse.json({ error: friendly(curErr) }, { status: 400 });

  const row = { tenant_id: tenantId, updated_at: new Date().toISOString() };
  if (!current?.public_key) row.public_key = `cl_${crypto.randomBytes(16).toString("hex")}`;
  if (body.bot_name !== undefined) row.bot_name = String(body.bot_name || "").trim().slice(0, 40) || "Assistant";
  if (body.greeting !== undefined) row.greeting = String(body.greeting || "").trim().slice(0, 300) || "Hi! How can I help you today?";
  if (body.no_agent_message !== undefined) row.no_agent_message = String(body.no_agent_message || "").trim().slice(0, 300);
  if (body.theme_color !== undefined) {
    const c = String(body.theme_color || "").trim();
    if (!HEX.test(c)) return NextResponse.json({ error: "Colour must look like #2563eb." }, { status: 400 });
    row.theme_color = c;
  }
  if (body.allowed_domains !== undefined) row.allowed_domains = cleanDomains(body.allowed_domains);
  if (body.ask_email !== undefined) row.ask_email = Boolean(body.ask_email);
  if (body.reply_timeout_seconds !== undefined) row.reply_timeout_seconds = clampInt(body.reply_timeout_seconds, 15, 600, 60);
  if (body.max_open_chats !== undefined) row.max_open_chats = clampInt(body.max_open_chats, 1, 20, 3);
  if (body.eligible_roles !== undefined) row.eligible_roles = cleanRoles(body.eligible_roles);

  const turningOn = body.enabled === true && !current?.enabled;
  if (body.enabled !== undefined) row.enabled = Boolean(body.enabled);

  try {
    if (body.enabled === true) row.project_id = await ensureChatCampaign(supabase, tenantId, caller.profile);
  } catch (e) {
    return NextResponse.json({ error: safeMsg(e, "Could not create the chat campaign.") }, { status: 400 });
  }

  const { error } = await supabase.from("chat_settings").upsert(row, { onConflict: "tenant_id" });
  if (error) return NextResponse.json({ error: friendly(error) }, { status: 400 });

  if (turningOn && row.project_id) {
    // everybody whose role may take chats joins the chat campaign; the admin can remove people later
    await addAllEligible(supabase, tenantId, row.project_id, { eligible_roles: row.eligible_roles || current?.eligible_roles }).catch(() => {});
  }

  if (body.enabled !== undefined && (turningOn || (body.enabled === false && current?.enabled))) {
    await recordAdminActivity({
      supabaseClient: supabase, tenantId, actor: caller.profile, category: "chat",
      action: body.enabled ? "chat_enabled" : "chat_disabled", entityType: "chat_settings", entityId: tenantId, entityName: "Website chat",
    }).catch(() => {});
  }

  const st = await readState(supabase, tenantId);
  return NextResponse.json({ ok: true, ...st });
}
