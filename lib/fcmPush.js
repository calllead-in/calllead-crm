// Firebase Cloud Messaging (HTTP v1) sender. Server only. No extra npm package: the service-account JWT
// is signed with Node's crypto. Env (Vercel): FIREBASE_PROJECT_ID plus FIREBASE_SERVICE_ACCOUNT_JSON or
// FIREBASE_SERVICE_ACCOUNT_BASE64. Never commit the key file.
import { createSign } from "crypto";
import { normalizeIndianPhone } from "@/lib/phoneIndia";
import { safeFetch } from "@/lib/safeFetch";

let cachedCreds = null;
let cachedToken = { value: "", exp: 0 };

function credentials() {
  if (cachedCreds) return cachedCreds;
  const raw =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64
      ? Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64, "base64").toString("utf8")
      : "");
  if (!raw) return null;
  try {
    const c = JSON.parse(raw);
    if (!c.client_email || !c.private_key) return null;
    cachedCreds = { ...c, private_key: String(c.private_key).replace(/\\n/g, "\n") };
    return cachedCreds;
  } catch {
    return null;
  }
}

export const isFcmConfigured = () => Boolean(process.env.FIREBASE_PROJECT_ID && credentials());

async function accessToken() {
  if (cachedToken.value && Date.now() < cachedToken.exp - 60_000) return cachedToken.value;
  const c = credentials();
  if (!c) throw new Error("Firebase service account is not configured.");
  const aud = c.token_uri || "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: c.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud, iat: now, exp: now + 3600,
  })}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(c.private_key).toString("base64url");
  const res = await safeFetch(aud, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error(j.error_description || "Could not get a Firebase access token.");
  cachedToken = { value: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return cachedToken.value;
}

const str = (v, max = 1000) => String(v ?? "").slice(0, max);

/**
 * Data-only, high-priority message: Android calls FirebaseMessagingService.onMessageReceived even when the
 * app is in the background or closed, and the app builds the notification with Call / SMS / WhatsApp buttons.
 * Returns { ok } or { ok:false, unregistered, error }.
 */
export async function sendAndroidActionNotification({
  fcmToken, actionId, actionType, phone = "", leadId = "", leadName = "Customer", campaignName = "",
  bodyText = "", subject = "", emailTo = "", phoneHidden = false,
}) {
  if (!fcmToken) return { ok: false, error: "no_fcm_token" };
  if (!isFcmConfigured()) return { ok: false, error: "fcm_not_configured" };
  try {
    const norm = normalizeIndianPhone(phone);
    const res = await safeFetch(`https://fcm.googleapis.com/v1/projects/${process.env.FIREBASE_PROJECT_ID}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token: fcmToken,
          data: {
            action_id: str(actionId, 64), action_type: str(actionType, 16), lead_id: str(leadId, 64),
            lead_name: str(leadName, 120), campaign_name: str(campaignName, 120),
            phone_raw: str(phone, 20), phone_10: norm.national10, phone_e164: norm.e164, phone_wa: norm.waDigits,
            body_text: str(bodyText, 1500), subject: str(subject, 300), email_to: str(emailTo, 200),
            phone_hidden: phoneHidden ? "1" : "0", created_at: new Date().toISOString(),
          },
          android: { priority: "high", ttl: "120s" },
        },
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, messageId: j.name };
    const code = j?.error?.details?.find?.((d) => d.errorCode)?.errorCode || j?.error?.status || "";
    return { ok: false, status: res.status, unregistered: res.status === 404 || code === "UNREGISTERED", error: j?.error?.message || code };
  } catch (e) {
    return { ok: false, error: e?.message || "push_failed" };
  }
}

/**
 * Plain notification (Step 7, website chat). Sent with a "notification" block and NO data, so:
 * - app closed or in background: Android shows it by itself and a tap opens the app (works with the current APK);
 * - app open: nothing extra (the in-app bell already alerts), and older app versions never mistake it for a call action.
 */
export async function sendAndroidNotice({ fcmToken, title, body, tag = "", channelId = "crm_actions_channel" }) {
  if (!fcmToken) return { ok: false, error: "no_fcm_token" };
  if (!isFcmConfigured()) return { ok: false, error: "fcm_not_configured" };
  try {
    const res = await safeFetch(`https://fcm.googleapis.com/v1/projects/${process.env.FIREBASE_PROJECT_ID}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token: fcmToken,
          notification: { title: str(title, 80), body: str(body, 160) },
          android: {
            priority: "high",
            ttl: "120s",
            notification: { channel_id: channelId, ...(tag ? { tag: str(tag, 64) } : {}), sound: "default" },
          },
        },
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, messageId: j.name };
    const code = j?.error?.details?.find?.((d) => d.errorCode)?.errorCode || j?.error?.status || "";
    return { ok: false, status: res.status, unregistered: res.status === 404 || code === "UNREGISTERED", error: j?.error?.message || code };
  } catch (e) {
    return { ok: false, error: e?.message || "push_failed" };
  }
}
