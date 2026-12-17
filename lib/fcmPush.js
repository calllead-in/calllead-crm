import { GoogleAuth } from "google-auth-library";
import { normalizeIndianPhone } from "./phoneIndia";

let cachedAuthClient = null;

function getGoogleAuth() {
  if (cachedAuthClient) return cachedAuthClient;

  // Prefer base64 or JSON string env var on Vercel so no JSON key file is committed
  const rawJson =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64
      ? Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64, "base64").toString("utf8")
      : null);

  if (!rawJson) {
    throw new Error("Missing FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_BASE64");
  }

  const credentials = JSON.parse(rawJson);
  cachedAuthClient = new GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/firebase.messaging"],
  });
  return cachedAuthClient;
}

export async function sendAndroidActionNotification({
  fcmToken,
  projectId: fcmProjectId,
  actionType, // "call" | "sms" | "whatsapp" | "email"
  actionId,
  phone,
  leadId = "",
  leadName = "Customer",
  campaignName = "",
  bodyText = "",
}) {
  if (!fcmToken) return { ok: false, skipped: "no_fcm_token" };

  const targetProjectId = fcmProjectId || process.env.FIREBASE_PROJECT_ID;
  if (!targetProjectId) {
    throw new Error("Missing FIREBASE_PROJECT_ID");
  }

  const auth = getGoogleAuth();
  const client = await auth.getClient();
  const { token: accessToken } = await client.getAccessToken();

  const norm = normalizeIndianPhone(phone);

  // FCM data values must all be strings
  const dataPayload = {
    action_id: String(actionId || ""),
    action_type: String(actionType || "call"),
    lead_id: String(leadId || ""),
    lead_name: String(leadName || "Customer"),
    campaign_name: String(campaignName || ""),
    phone_raw: String(phone || ""),
    phone_10: String(norm.national10 || ""),
    phone_e164: String(norm.e164 || ""),
    phone_wa: String(norm.waDigits || ""),
    body_text: String(bodyText || ""),
    created_at: new Date().toISOString(),
  };

  const url = `https://fcm.googleapis.com/v1/projects/${targetProjectId}/messages:send`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: {
        token: fcmToken,
        data: dataPayload,
        android: {
          priority: "high",
          ttl: "120s",
        },
      },
    }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, status: res.status, error: json };
  }
  return { ok: true, messageId: json.name };
}
