// Strict webhook check: HMAC-SHA256 over "<x-timestamp>.<raw body>", 5 minute window, one use per signature.
import crypto from "crypto";
import { rateLimit } from "@/lib/rateLimit";
import { secureEqual } from "@/lib/secureCompare";

const WINDOW_SEC = 300;

export const flagOn = (name) => String(process.env[name] || "").trim().toLowerCase() === "true";

export async function verifySignedWebhook(req, rawBody, secret, supabase, scope) {
  if (!secret) return { ok: false, status: 503, error: "Webhook secret is not configured." };
  const denied = { ok: false, status: 401, error: "Invalid or expired webhook signature." };

  const ts = String(req.headers.get("x-timestamp") || "").trim();
  if (!/^\d{10}$/.test(ts) || Math.abs(Date.now() / 1000 - Number(ts)) > WINDOW_SEC) return denied;

  const given = String(req.headers.get("x-signature") || "").trim().replace(/^sha256=/i, "").toLowerCase();
  const expected = crypto.createHmac("sha256", secret).update(`${ts}.${rawBody}`).digest("hex");
  if (!secureEqual(given, expected)) return denied;

  // Replay guard (best effort: the shared counter is check-then-insert, not atomic).
  const fresh = await rateLimit(supabase, `replay:${scope}:${expected}`, 1, WINDOW_SEC * 2 + 60);
  return fresh ? { ok: true } : { ok: false, status: 409, error: "Duplicate webhook delivery." };
}
