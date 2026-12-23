// Public "Contact us" form. Sends the enquiry by email (Brevo) to CONTACT_FORM_TO, or to the company email saved
// by the Super Admin. Only the consent proof is stored (consent_records). Basic spam guards: hidden field, length limits, per-address rate limit.
import { NextResponse } from "next/server";
import { getBrevoConfig } from "@/lib/signupHelpers";
import { getPublicCompany } from "@/lib/companyPublic.server";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { POLICY_VERSION } from "@/lib/accountSecurity.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const hits = new Map(); // ip -> recent timestamps (best effort: per server instance)
function tooMany(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 2000) hits.clear();
  return list.length > 5;
}

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, n);
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const say = (error, status) => NextResponse.json({ ok: false, error }, { status });

export async function POST(req) {
  let b;
  try { b = await req.json(); } catch { return say("Please try again.", 400); }
  if (b?.website) return NextResponse.json({ ok: true }); // hidden field filled in: a bot, pretend it worked

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  if (tooMany(ip)) return say("Too many messages. Please try again in a few minutes.", 429);

  const name = clip(b?.name, 80);
  const phone = clip(b?.phone, 20);
  const email = clip(b?.email, 120);
  const company = clip(b?.company, 120);
  const message = String(b?.message ?? "").replace(/\r/g, "").trim().slice(0, 2000);

  if (name.length < 2) return say("Please enter your name.", 400);
  if (message.length < 10) return say("Please write a short message (at least 10 characters).", 400);
  const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  const okPhone = phone.replace(/\D/g, "").length >= 10;
  if (!okEmail && !okPhone) return say("Please give a valid email or a 10-digit phone number so we can reply.", 400);

  if (b?.consent_service !== "on") return say("Please tick the box to agree that we may call and email you.", 400);
  const offers = b?.consent_offers === "on";

  const co = await getPublicCompany();
  const to = clip(process.env.CONTACT_FORM_TO, 120) || co.email;
  const { apiKey, senderName, senderEmail } = getBrevoConfig();
  if (!to || !apiKey || !senderEmail) return say("The form is not set up yet. Please use the chat button.", 503);

  const lines = [`Name: ${name}`, `Phone: ${phone || "-"}`, `Email: ${email || "-"}`, `Company: ${company || "-"}`, `Consent - Service: Yes, Offers: ${offers ? "Yes" : "No"}`, "", message];
  // Proof of consent is saved first: an enquiry is not accepted without it.
  const record = {
    email: okEmail ? email : null,
    phone: phone || null,
    policy_version: POLICY_VERSION,
    page: clip(req.headers.get("referer"), 300) || "/contact",
    ip: ip.slice(0, 64),
    user_agent: clip(req.headers.get("user-agent"), 300),
  };
  const sources = offers ? ["contact_form", "contact_form_offers"] : ["contact_form"];
  const { error: consentError } = await getServiceSupabase()
    .from("consent_records")
    .insert(sources.map((source) => ({ ...record, source })));
  if (consentError) {
    console.error("[contact] consent save failed", consentError.message);
    return say("We could not send your message. Please use the chat button.", 500);
  }

  try {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": apiKey },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to, name: "CallLead team" }],
        ...(okEmail ? { replyTo: { email, name } } : {}),
        subject: `Website enquiry from ${name}`,
        textContent: lines.join("\n"),
        htmlContent: `<p>${lines.map(esc).join("<br>")}</p>`,
      }),
    });
    if (!r.ok) {
      console.error("[contact] Brevo error", r.status, await r.text().catch(() => ""));
      return say("We could not send your message. Please use the chat button.", 502);
    }
  } catch (e) {
    console.error("[contact] send failed", e?.message || e);
    return say("We could not send your message. Please use the chat button.", 502);
  }
  return NextResponse.json({ ok: true });
}
