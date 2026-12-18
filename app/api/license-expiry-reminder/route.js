import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { recordAdminActivity } from "@/lib/activityTracker";
import { escapeHtml, sendBrevoTransactionalEmail } from "@/lib/signupHelpers";
import { SITE } from "@/lib/siteConfig";

const ALLOWED_ROLES = new Set(["super_admin", "platform_ops", "billing", "billing_admin"]);
const WINDOW_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const RESEND_GUARD_MS = DAY_MS; // block a second successful send within 24h

function fmtDate(value) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    const caller = await getCallerProfile(req, supabase);
    if (caller.error) return NextResponse.json({ error: caller.error }, { status: caller.status });
    const profile = caller.profile;
    if (!ALLOWED_ROLES.has(profile.role)) {
      return NextResponse.json({ error: "Not authorized to send expiry reminders" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const periodId = String(body?.license_period_id || "").trim();
    if (!periodId) return NextResponse.json({ error: "license_period_id is required" }, { status: 400 });

    const { data: period, error: pErr } = await supabase
      .from("license_periods")
      .select("id, tenant_id, seat_count, starts_at, ends_at")
      .eq("id", periodId)
      .maybeSingle();
    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 400 });
    if (!period) return NextResponse.json({ error: "License not found" }, { status: 404 });
    if (!period.ends_at) {
      return NextResponse.json({ error: "This license has no end date." }, { status: 400 });
    }

    const nowMs = Date.now();
    const endMs = new Date(period.ends_at).getTime();
    if (endMs <= nowMs) {
      return NextResponse.json({ error: "This license has already expired." }, { status: 400 });
    }
    if (endMs - nowMs > WINDOW_DAYS * DAY_MS) {
      return NextResponse.json(
        { error: `Reminders can only be sent within ${WINDOW_DAYS} days of expiry.` },
        { status: 400 }
      );
    }

    // Skip when a later license already covers the next period.
    const { data: others, error: oErr } = await supabase
      .from("license_periods")
      .select("id, starts_at, ends_at")
      .eq("tenant_id", period.tenant_id)
      .neq("id", period.id);
    if (oErr) return NextResponse.json({ error: oErr.message }, { status: 400 });
    const covered = (others || []).some((o) => {
      const s = o.starts_at ? new Date(o.starts_at).getTime() : -Infinity;
      const e = o.ends_at ? new Date(o.ends_at).getTime() : Infinity;
      return s <= endMs + 60 * 1000 && e > endMs;
    });
    if (covered) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        message: "Skipped: a later license already covers the next period.",
      });
    }

    const { data: recent } = await supabase
      .from("license_expiry_reminders")
      .select("created_at")
      .eq("license_period_id", period.id)
      .eq("status", "sent")
      .order("created_at", { ascending: false })
      .limit(1);
    if (recent?.[0] && nowMs - new Date(recent[0].created_at).getTime() < RESEND_GUARD_MS) {
      return NextResponse.json(
        { error: "A reminder was already sent for this license in the last 24 hours." },
        { status: 429 }
      );
    }

    const { data: tenant } = await supabase
      .from("tenants")
      .select("id, name, billing_email")
      .eq("id", period.tenant_id)
      .maybeSingle();
    const { data: owners } = await supabase
      .from("profiles")
      .select("full_name, email")
      .eq("tenant_id", period.tenant_id)
      .eq("role", "tenant_admin")
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(1);
    const owner = owners?.[0] || null;
    const toEmail = String(owner?.email || tenant?.billing_email || "").trim();
    if (!toEmail) {
      return NextResponse.json({ error: "No tenant owner email found for this tenant." }, { status: 400 });
    }

    const tenantName = tenant?.name || "your company";
    const ownerName = owner?.full_name || "there";
    const expiryText = fmtDate(period.ends_at);
    const daysLeft = Math.max(1, Math.ceil((endMs - nowMs) / DAY_MS));
    const subject = `Your ${SITE.short} license expires on ${expiryText}`;
    const textContent =
      `Hi ${ownerName},\n\nThe ${period.seat_count}-seat license for ${tenantName} expires on ${expiryText} ` +
      `(${daysLeft} day${daysLeft === 1 ? "" : "s"} left). Please renew from the Payment tab to avoid interruption.\n\n` +
      `${SITE.url}\n`;
    const htmlContent = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden">
        <div style="background:#1d4ed8;color:#fff;padding:16px 24px;font-size:18px;font-weight:700">License expiring soon</div>
        <div style="padding:20px 24px;color:#0f172a;font-size:14px;line-height:1.6">
          <p>Hi ${escapeHtml(ownerName)},</p>
          <p>The <strong>${escapeHtml(period.seat_count)}-seat</strong> license for <strong>${escapeHtml(tenantName)}</strong>
          expires on <strong>${escapeHtml(expiryText)}</strong> (${daysLeft} day${daysLeft === 1 ? "" : "s"} left).</p>
          <p>Please renew from the <strong>Payment</strong> tab to avoid any interruption to your team.</p>
          <p><a href="${escapeHtml(SITE.url)}" style="color:#1d4ed8">Open ${escapeHtml(SITE.short)}</a></p>
        </div>
      </div>`;

    const result = await sendBrevoTransactionalEmail({
      toEmail,
      toName: ownerName,
      subject,
      htmlContent,
      textContent,
    });

    // Optional internal copy; its failure never fails the reminder.
    const copyTo = String(process.env.EXPIRY_REMINDER_NOTIFY_EMAIL || "").trim();
    let copySentTo = null;
    if (result.sent && copyTo && copyTo.toLowerCase() !== toEmail.toLowerCase()) {
      const copy = await sendBrevoTransactionalEmail({
        toEmail: copyTo,
        toName: copyTo,
        subject: `[Copy] ${subject} - ${tenantName}`,
        htmlContent,
        textContent,
      });
      if (copy.sent) copySentTo = copyTo;
    }

    const { error: logErr } = await supabase.from("license_expiry_reminders").insert({
      tenant_id: period.tenant_id,
      license_period_id: period.id,
      sent_to: toEmail,
      copy_sent_to: copySentTo,
      status: result.sent ? "sent" : "failed",
      error: result.sent ? null : String(result.reason || "Unknown error").slice(0, 500),
      expires_at: period.ends_at,
      sent_by: profile.id,
      sent_by_name: profile.full_name || profile.email || null,
    });
    if (logErr) console.error("[license-expiry-reminder] log insert error:", logErr.message);

    await recordAdminActivity({
      supabaseClient: supabase,
      tenantId: period.tenant_id,
      actor: profile,
      category: "license",
      action: result.sent ? "expiry_reminder_sent" : "expiry_reminder_failed",
      entityType: "license_period",
      entityId: period.id,
      entityName: tenantName,
      details: { sent_to: toEmail, copy_sent_to: copySentTo, expires_at: period.ends_at, error: result.sent ? null : result.reason },
    });

    if (!result.sent) {
      return NextResponse.json({ error: `Email not sent: ${result.reason || "unknown error"}` }, { status: 502 });
    }
    return NextResponse.json({ ok: true, message: `Expiry reminder sent to ${toEmail}.`, sent_to: toEmail });
  } catch (err) {
    return NextResponse.json({ error: err?.message || "Unexpected error" }, { status: 500 });
  }
}
