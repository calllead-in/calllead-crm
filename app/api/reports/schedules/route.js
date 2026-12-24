import { NextResponse } from "next/server";
import { safeMsg } from "@/lib/apiError";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { ADMIN_ROLES, FREQUENCIES } from "@/lib/reportSchedule";
import { runSchedule } from "@/lib/reportEmail.server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/i;
const MAX_SCHEDULES = 10;
const MAX_RECIPIENTS = 5;
const SEND_NOW_GAP_MS = 2 * 60 * 1000;
const fail = (error, status = 400) => NextResponse.json({ error }, { status });

// Only admins: these emails carry customer data out of the CRM.
async function admin(req, tenantParam) {
  const supabase = getServiceSupabase();
  if (!supabase) return { res: fail("Supabase server client not configured.", 500) };
  const caller = await getCallerProfile(req, supabase);
  if (caller.error || !caller.profile) return { res: fail(caller.error || "Unauthorized", caller.status || 401) };
  const me = caller.profile;
  if (!ADMIN_ROLES.includes(me.role)) return { res: fail("Only an admin can manage emailed reports.", 403) };
  const tenantId = (me.role === "super_admin" && tenantParam) || me.tenant_id;
  if (!tenantId) return { res: fail("Choose a company first.") };
  return { supabase, me, tenantId };
}

async function handle(req, work) {
  try {
    const body = req.method === "GET" ? {} : await req.json().catch(() => ({}));
    const who = await admin(req, new URL(req.url).searchParams.get("tenant_id"));
    return who.res || (await work(who, body));
  } catch (err) {
    return fail(safeMsg(err), 500);
  }
}

export const GET = (req) =>
  handle(req, async ({ supabase, tenantId }) => {
    const { data, error } = await supabase
      .from("report_schedules").select("*").eq("tenant_id", tenantId).order("created_at", { ascending: false });
    if (error) return fail("Run the database migration 20261231_01_report_emails.sql to use emailed reports.");
    return NextResponse.json({ schedules: data });
  });

export const POST = (req) =>
  handle(req, async ({ supabase, me, tenantId }, body) => {
    const recipients = [...new Set(String(body.recipients || "").split(/[\s,;]+/).map((e) => e.toLowerCase()).filter(Boolean))];
    if (!recipients.length || recipients.length > MAX_RECIPIENTS || recipients.some((e) => e.length > 254 || !EMAIL_RE.test(e))) {
      return fail(`Enter 1 to ${MAX_RECIPIENTS} valid email addresses, separated by commas.`);
    }
    if (!FREQUENCIES.includes(body.frequency) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time_ist || "")) {
      return fail("Choose how often and at what time.");
    }
    const { count } = await supabase
      .from("report_schedules").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId);
    if (count >= MAX_SCHEDULES) return fail(`A company can have up to ${MAX_SCHEDULES} email schedules.`);
    const name = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 80) || `${body.frequency} report`;
    const { error } = await supabase.from("report_schedules").insert({
      tenant_id: tenantId, created_by: me.id, name, frequency: body.frequency, time_ist: body.time_ist, recipients,
    });
    return error ? fail(safeMsg(error)) : NextResponse.json({ ok: true });
  });

// { id, active } pauses or resumes; { id, send_now: true } mails it immediately.
export const PATCH = (req) =>
  handle(req, async ({ supabase, me, tenantId }, body) => {
    const { data: s } = await supabase
      .from("report_schedules").select("*").eq("id", String(body.id || "")).eq("tenant_id", tenantId).maybeSingle();
    if (!s) return fail("Schedule not found.", 404);
    if (body.send_now) {
      if (s.last_sent_at && Date.now() - new Date(s.last_sent_at).getTime() < SEND_NOW_GAP_MS) {
        return fail("This report was just sent. Wait 2 minutes.", 429);
      }
      const r = await runSchedule(supabase, s);
      return r.ok ? NextResponse.json({ ok: true }) : fail(r.reason, 502);
    }
    // Resuming restarts the clock, so a long-paused schedule does not fire at once.
    const patch = body.active ? { active: true, created_by: me.id, created_at: new Date().toISOString() } : { active: false };
    const { error } = await supabase.from("report_schedules").update(patch).eq("id", s.id);
    return error ? fail(safeMsg(error)) : NextResponse.json({ ok: true });
  });

export const DELETE = (req) =>
  handle(req, async ({ supabase, tenantId }, body) => {
    const { error } = await supabase
      .from("report_schedules").delete().eq("id", String(body.id || "")).eq("tenant_id", tenantId);
    return error ? fail(safeMsg(error)) : NextResponse.json({ ok: true });
  });
