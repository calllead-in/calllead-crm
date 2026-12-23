import { sendBrevoTransactionalEmail } from "@/lib/signupHelpers";
import { recordAdminActivity } from "@/lib/activityTracker";

const DAY = 24 * 60 * 60 * 1000;
export const MAX_STAGE = 5;
// Stages that the daily cron sends on its own: 5 days before and the last 24 hours.
export const AUTO_STAGES = [5, 1];
export const REMINDER_ROLES = new Set(["super_admin", "platform_ops", "billing", "billing_admin"]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isEmail = (v) => EMAIL_RE.test(String(v || "").trim());

const esc = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Which "days left" stage a licence end date is in right now (5..1), or null. */
export function stageFor(endsAt, now = Date.now()) {
  if (!endsAt) return null;
  const left = new Date(endsAt).getTime() - now;
  if (!Number.isFinite(left) || left <= 0) return null;
  const s = Math.ceil(left / DAY);
  return s >= 1 && s <= MAX_STAGE ? s : null;
}

/**
 * Renewal check: compares total seats just before this licence ends with total seats
 * that are in force from the next day onwards. Same or more seats => no reminder needed.
 */
export function isCoveredByRenewal(period, tenantPeriods = []) {
  const endMs = new Date(period.ends_at).getTime();
  const seats = (p) => Number(p.seat_count || 0);
  const startOf = (p) => (p.starts_at ? new Date(p.starts_at).getTime() : 0);
  const endOf = (p) => (p.ends_at ? new Date(p.ends_at).getTime() : Infinity);
  let before = 0;
  let after = 0;
  for (const p of tenantPeriods) {
    if (startOf(p) <= endMs - 1 && endOf(p) > endMs - 1) before += seats(p);
    if (startOf(p) <= endMs + DAY && endOf(p) > endMs + 60 * 1000) after += seats(p);
  }
  return before > 0 && after >= before;
}

export function fmtIst(value) {
  try {
    return new Date(value).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
    }) + " IST";
  } catch {
    return String(value || "");
  }
}

/** All active licences ending within 5 days, with reminder state per licence. */
export async function loadExpiryOverview(supabase, now = Date.now()) {
  const nowIso = new Date(now).toISOString();
  const horizonIso = new Date(now + MAX_STAGE * DAY).toISOString();
  const { data: cands, error } = await supabase
    .from("license_periods")
    .select("id, tenant_id, seat_count, starts_at, ends_at, reason")
    .gt("ends_at", nowIso).lte("ends_at", horizonIso).lte("starts_at", nowIso).gt("seat_count", 0)
    .order("ends_at", { ascending: true });
  if (error) throw new Error(error.message);
  if (!cands?.length) return { items: [], summary: { needs_action: 0, sent: 0, covered: 0, total: 0 } };

  const tenantIds = [...new Set(cands.map((c) => c.tenant_id))];
  const periodIds = cands.map((c) => c.id);
  const [pRes, tRes, aRes, lRes] = await Promise.all([
    supabase.from("license_periods").select("id, tenant_id, seat_count, starts_at, ends_at")
      .in("tenant_id", tenantIds).or(`ends_at.is.null,ends_at.gt.${nowIso}`),
    supabase.from("tenants").select("id, name, billing_email").in("id", tenantIds),
    supabase.from("profiles").select("tenant_id, email, full_name, created_at")
      .in("tenant_id", tenantIds).eq("role", "tenant_admin").eq("is_active", true)
      .order("created_at", { ascending: true }),
    supabase.from("license_expiry_reminder_log")
      .select("license_period_id, stage, mode, status, to_email, created_at, sent_by_name")
      .in("license_period_id", periodIds).in("status", ["sent", "sending"]).order("created_at", { ascending: true }),
  ]);

  const tenantMap = new Map((tRes.data || []).map((t) => [String(t.id), t]));
  const adminMap = new Map();
  for (const a of aRes.data || []) {
    if (!adminMap.has(String(a.tenant_id)) && isEmail(a.email)) adminMap.set(String(a.tenant_id), a);
  }
  const periodsByTenant = new Map();
  for (const p of pRes.data || []) {
    const k = String(p.tenant_id);
    if (!periodsByTenant.has(k)) periodsByTenant.set(k, []);
    periodsByTenant.get(k).push(p);
  }
  const logsByPeriod = new Map();
  for (const l of lRes.data || []) {
    const k = String(l.license_period_id);
    if (!logsByPeriod.has(k)) logsByPeriod.set(k, []);
    logsByPeriod.get(k).push(l);
  }

  const items = cands.map((c) => {
    const tid = String(c.tenant_id);
    const tenant = tenantMap.get(tid);
    const admin = adminMap.get(tid);
    const email = admin?.email || (isEmail(tenant?.billing_email) ? tenant.billing_email : "");
    const stage = stageFor(c.ends_at, now);
    const sent = (logsByPeriod.get(String(c.id)) || []).map((l) => ({
      stage: l.stage, mode: l.mode, status: l.status, to_email: l.to_email, sent_at: l.created_at, sent_by_name: l.sent_by_name,
    }));
    const covered = isCoveredByRenewal(c, periodsByTenant.get(tid) || []);
    const currentSent = sent.find((s) => s.stage === stage);
    return {
      license_period_id: c.id,
      tenant_id: c.tenant_id,
      tenant_name: tenant?.name || "Unknown tenant",
      seat_count: c.seat_count,
      starts_at: c.starts_at,
      ends_at: c.ends_at,
      stage,
      covered,
      current_stage_sent: Boolean(currentSent),
      sent_stages: sent,
      recipient: { email, name: admin?.full_name || "", source: admin ? "tenant_admin" : email ? "billing_email" : "" },
      state: covered ? "covered" : currentSent ? "sent" : "needs",
    };
  });

  const summary = {
    total: items.length,
    needs_action: items.filter((i) => i.state === "needs").length,
    sent: items.filter((i) => i.state === "sent").length,
    covered: items.filter((i) => i.state === "covered").length,
  };
  return { items, summary };
}

const salesEmail = String(process.env.COMPANY_SALES_EMAIL || "sales@calllead.in").trim();

function buildEmail({ tenantName, adminName, seats, endsAt, stage }) {
  const appUrl = String(process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
  const link = appUrl ? `${appUrl}/portal` : "";
  const when = fmtIst(endsAt);
  const final = stage === 1;
  const subject = final
    ? `Final reminder: your ${tenantName} license expires within 24 hours`
    : `Your ${tenantName} license expires in ${stage} days`;
  const lead = final
    ? `Your license will expire within the next 24 hours (on ${when}).`
    : `Your license will expire in ${stage} days (on ${when}).`;
  const text = `Hello ${adminName || "there"},\n\n${lead}\nSeats: ${seats}\n\nPlease renew from Account Setup > Payment to avoid any interruption to calling.${link ? `\n${link}` : ""}\n\nPayment questions: ${salesEmail}\n\nThank you,\nCallLead`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a;line-height:1.6">
<p>Hello ${esc(adminName || "there")},</p>
<p><strong>${esc(lead)}</strong></p>
<p>Company: ${esc(tenantName)}<br/>Seats: ${esc(seats)}</p>
<p>Please renew from <em>Account Setup &rarr; Payment</em> to avoid any interruption to calling.</p>
${link ? `<p><a href="${esc(link)}" style="background:#2563eb;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Open portal</a></p>` : ""}
<p>Payment questions: <a href="mailto:${esc(salesEmail)}">${esc(salesEmail)}</a></p>
<p>Thank you,<br/>CallLead</p></div>`;
  return { subject, text, html };
}

/** Send one reminder (manual or auto). Never sends the same stage twice for a licence. */
export async function sendLicenseReminder({ supabase, licensePeriodId, mode = "manual", actor = null, toEmail = "", now = Date.now() }) {
  const nowIso = new Date(now).toISOString();
  const { data: period } = await supabase.from("license_periods")
    .select("id, tenant_id, seat_count, starts_at, ends_at").eq("id", licensePeriodId).maybeSingle();
  if (!period) return { ok: false, status: 404, error: "License not found." };
  if (period.starts_at && new Date(period.starts_at).getTime() > now) {
    return { ok: false, status: 400, error: "This license has not started yet." };
  }
  const stage = stageFor(period.ends_at, now);
  if (!stage) {
    return { ok: false, status: 400, error: "Reminders can only be sent during the last 5 days, before the license expires." };
  }

  const [{ data: tenant }, { data: tp }, { data: admins }] = await Promise.all([
    supabase.from("tenants").select("id, name, billing_email").eq("id", period.tenant_id).maybeSingle(),
    supabase.from("license_periods").select("id, tenant_id, seat_count, starts_at, ends_at")
      .eq("tenant_id", period.tenant_id).or(`ends_at.is.null,ends_at.gt.${nowIso}`),
    supabase.from("profiles").select("email, full_name").eq("tenant_id", period.tenant_id)
      .eq("role", "tenant_admin").eq("is_active", true).order("created_at", { ascending: true }),
  ]);

  if (isCoveredByRenewal(period, tp || [])) {
    return { ok: true, skipped: true, message: "Skipped: a renewal with the same or more seats is already added." };
  }

  const admin = (admins || []).find((a) => isEmail(a.email));
  const override = String(toEmail || "").trim();
  if (override && !isEmail(override)) return { ok: false, status: 400, error: "Recipient email is not valid." };
  const recipient = override || admin?.email || (isEmail(tenant?.billing_email) ? tenant.billing_email : "");
  if (!recipient) {
    return { ok: false, status: 400, error: "No email found for this tenant. Enter an email address and try again." };
  }

  // Free a stale reservation (crashed send) then reserve this stage.
  await supabase.from("license_expiry_reminder_log")
    .update({ status: "failed", error: "stale reservation" })
    .eq("license_period_id", period.id).eq("stage", stage).eq("status", "sending")
    .lt("created_at", new Date(now - 10 * 60 * 1000).toISOString());

  const { data: row, error: insErr } = await supabase.from("license_expiry_reminder_log").insert({
    license_period_id: period.id, tenant_id: period.tenant_id, stage, mode, status: "sending",
    to_email: recipient, ends_at: period.ends_at, sent_by: actor?.id || null,
    sent_by_name: actor?.full_name || actor?.email || (mode === "auto" ? "Automatic" : null),
  }).select("id").single();
  if (insErr) {
    if (insErr.code === "23505") {
      return { ok: true, skipped: true, message: `Day ${stage} reminder was already sent for this license.` };
    }
    return { ok: false, status: 500, error: insErr.message };
  }

  const tenantName = tenant?.name || "your company";
  const mail = buildEmail({ tenantName, adminName: admin?.full_name, seats: period.seat_count, endsAt: period.ends_at, stage });
  const res = await sendBrevoTransactionalEmail({
    toEmail: recipient, toName: admin?.full_name || tenantName,
    subject: mail.subject, htmlContent: mail.html, textContent: mail.text,
  });

  if (!res.sent) {
    await supabase.from("license_expiry_reminder_log").update({ status: "failed", error: String(res.reason || "send failed").slice(0, 500) }).eq("id", row.id);
    return { ok: false, status: 502, error: `Email could not be sent: ${res.reason || "unknown error"}` };
  }
  await supabase.from("license_expiry_reminder_log").update({ status: "sent" }).eq("id", row.id);

  const notify = String(process.env.EXPIRY_REMINDER_NOTIFY_EMAIL || "").trim();
  if (isEmail(notify) && notify.toLowerCase() !== recipient.toLowerCase()) {
    await sendBrevoTransactionalEmail({
      toEmail: notify, toName: "CallLead Billing",
      subject: `[Copy] ${mail.subject}`,
      htmlContent: `<p>Sent to ${esc(recipient)} (${esc(tenantName)}), day ${stage}, ${esc(mode)}.</p>${mail.html}`,
      textContent: `Sent to ${recipient} (${tenantName}), day ${stage}, ${mode}.\n\n${mail.text}`,
    }).catch(() => {});
  }

  await recordAdminActivity({
    supabaseClient: supabase, tenantId: period.tenant_id, actor: actor || null, category: "license",
    action: "expiry_reminder_sent", entityType: "license_period", entityId: period.id, entityName: tenantName,
    details: { stage, mode, to_email: recipient, ends_at: period.ends_at },
  });

  return { ok: true, sent: true, stage, to_email: recipient, message: `Day ${stage} reminder sent to ${recipient}.` };
}
