import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { supabaseConfig } from "@/lib/supabaseConfig";
import { getBrevoConfig, sendBrevoTransactionalEmail } from "@/lib/signupHelpers";
import { isFcmConfigured } from "@/lib/fcmPush";

export const dynamic = "force-dynamic";

// Super admin only. Checks that settings, database, email and push are working. Never returns a secret value.
async function requireSuperAdmin(req) {
  const caller = await getCallerProfile(req, getServiceSupabase());
  if (caller?.error || !caller?.profile) {
    return { error: NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 }) };
  }
  if (String(caller.profile.role || "").trim().toLowerCase() !== "super_admin") {
    return { error: NextResponse.json({ error: "Only the super admin can run system checks." }, { status: 403 }) };
  }
  return { caller };
}

const has = (...names) => names.some((n) => String(process.env[n] || "").trim());

async function timed(name, fn) {
  const t = Date.now();
  try {
    const r = await fn();
    return { name, ms: Date.now() - t, ...r };
  } catch (e) {
    return { name, ms: Date.now() - t, status: "fail", detail: String(e?.message || e).slice(0, 300) };
  }
}

async function fetchJson(url, headers) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(url, { headers, signal: ctl.signal, cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req) {
  const a = await requireSuperAdmin(req);
  if (a.error) return a.error;
  const supabase = getServiceSupabase();
  const checks = [];

  // 1. Settings (names only; a missing optional setting is a warning, a missing required one is a failure)
  const env = [
    ["Supabase server key", supabaseConfig.secretKey ? true : false, "fail"],
    ["SUPABASE_SERVICE_ROLE_KEY (campaign members, import logs)", has("SUPABASE_SERVICE_ROLE_KEY"), "fail"],
    ["NEXT_PUBLIC_SUPABASE_ANON_KEY (reports)", has("NEXT_PUBLIC_SUPABASE_ANON_KEY"), "fail"],
    ["BREVO_API_KEY", has("BREVO_API_KEY", "SENDINBLUE_API_KEY"), "fail"],
    ["BREVO_SENDER_EMAIL", has("BREVO_SENDER_EMAIL", "SMTP_FROM", "SENDER_EMAIL"), "fail"],
    ["NEXT_PUBLIC_APP_URL (website address)", has("NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_SITE_URL"), "warn"],
    ["FIREBASE_PROJECT_ID + service account (Android push)", has("FIREBASE_PROJECT_ID") && has("FIREBASE_SERVICE_ACCOUNT_JSON", "FIREBASE_SERVICE_ACCOUNT_BASE64"), "warn"],
    ["CRON_SECRET (daily licence reminders)", has("CRON_SECRET"), "warn"],
    ["WEBHOOK_SECRET (call webhook)", has("WEBHOOK_SECRET", "CALLLEAD_WEBHOOK_SECRET", "SIMPLE2CALL_WEBHOOK_SECRET", "WEBHOOK_SIGNING_SECRET"), "warn"],
    ["CAMPAIGN_INGEST_SECRET (lead API keys)", has("CAMPAIGN_INGEST_SECRET"), "warn"],
    ["NEXT_PUBLIC_SITE_CHAT_KEY (chat button on our own website)", has("NEXT_PUBLIC_SITE_CHAT_KEY", "NEXT_PUBLIC_CHAT_KEY"), "warn"],
  ];
  for (const [name, ok, level] of env) {
    checks.push({ group: "Settings", name, status: ok ? "ok" : level, detail: ok ? "Set" : "Not set" });
  }

  // 2. Database: every table the app and chat use, with speed
  const tables = ["tenants", "profiles", "projects", "leads", "call_logs", "user_session_logs", "chat_settings", "chat_faqs", "chat_conversations", "chat_messages", "chat_rate_events"];
  const dbChecks = await Promise.all(
    tables.map((t) =>
      timed(`Table ${t}`, async () => {
        const { count, error } = await supabase.from(t).select("*", { count: "exact", head: true });
        if (error) return { status: "fail", detail: error.message };
        return { status: "ok", detail: `${count ?? 0} rows` };
      })
    )
  );
  dbChecks.forEach((c) => checks.push({ group: "Database", ...c }));

  // 3. Email (Brevo): account reachable, and the sender address is a verified sender. No email is sent here.
  const { apiKey, senderEmail } = getBrevoConfig();
  if (apiKey) {
    checks.push({
      group: "Email",
      ...(await timed("Brevo account", async () => {
        const r = await fetchJson("https://api.brevo.com/v3/account", { "api-key": apiKey, accept: "application/json" });
        if (!r.ok) return { status: "fail", detail: `Brevo said HTTP ${r.status}: ${String(r.body?.message || "").slice(0, 120)}` };
        const plans = (r.body.plan || []).map((p) => `${p.type}${p.credits != null ? ` (${p.credits} credits)` : ""}`).join(", ");
        return { status: "ok", detail: `Connected. ${plans || "plan not shown"}` };
      })),
    });
    checks.push({
      group: "Email",
      ...(await timed("Sender address is verified", async () => {
        const r = await fetchJson("https://api.brevo.com/v3/senders", { "api-key": apiKey, accept: "application/json" });
        if (!r.ok) return { status: "warn", detail: `Could not read senders (HTTP ${r.status}).` };
        const m = (r.body.senders || []).find((s) => String(s.email).toLowerCase() === senderEmail.toLowerCase());
        if (!m) return { status: "fail", detail: `${senderEmail} is not a sender in Brevo. Emails will be rejected.` };
        return m.active ? { status: "ok", detail: `${senderEmail} is active` } : { status: "fail", detail: `${senderEmail} exists but is not active in Brevo.` };
      })),
    });
  } else {
    checks.push({ group: "Email", name: "Brevo account", status: "fail", detail: "BREVO_API_KEY is not set." });
  }

  // 4. Push and chat
  checks.push({ group: "Push", name: "Firebase configured", status: isFcmConfigured() ? "ok" : "warn", detail: isFcmConfigured() ? "Project and key present" : "Not configured: Android alerts will not send." });
  const { count: chatOn } = await supabase.from("chat_settings").select("*", { count: "exact", head: true }).eq("enabled", true);
  checks.push({ group: "Chat", name: "Companies with chat switched on", status: "ok", detail: String(chatOn ?? 0) });

  const failed = checks.filter((c) => c.status === "fail").length;
  const warned = checks.filter((c) => c.status === "warn").length;
  return NextResponse.json({ ok: true, failed, warned, checks, at: new Date().toISOString() });
}

// Sends one real test email through Brevo so delivery can be confirmed in an inbox.
export async function POST(req) {
  const a = await requireSuperAdmin(req);
  if (a.error) return a.error;
  const body = await req.json().catch(() => ({}));
  const to = String(body.to || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const r = await sendBrevoTransactionalEmail({
    toEmail: to,
    subject: "CallLead test email",
    htmlContent: "<p>This is a test email from your CallLead system check. If you can read this, email delivery works.</p>",
    textContent: "This is a test email from your CallLead system check. If you can read this, email delivery works.",
  });
  return NextResponse.json({ ok: Boolean(r.sent), sent: Boolean(r.sent), reason: r.reason || "" }, { status: r.sent ? 200 : 502 });
}
