// Authentication for the Android app's endpoints.
//   Authorization: Bearer <Supabase JWT>   -> normal signed-in user (same as the website)
//   Authorization: Bearer s2cd_<token>     -> this phone's device token (background sync, works while
//                                             the app is closed and never signs the web session out)
// Device tokens are random, stored hashed, tied to one user, revocable, and the user's profile is
// re-checked on every request (inactive user = rejected).
import { createHash } from "crypto";
import { getCallerProfile, extractBearerToken } from "@/lib/supabaseServer";
import { accessBlock, MUST_CHANGE_MSG } from "@/lib/accountSecurity.server";

export const DEVICE_PREFIX = "s2cd_";
export const hashDeviceToken = (t) => createHash("sha256").update(String(t)).digest("hex");

const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 500;
const cache = new Map(); // tokenHash -> { at, value }

export async function getMobileCaller(req, supabase) {
  const token = extractBearerToken(req);
  if (!token.startsWith(DEVICE_PREFIX)) return getCallerProfile(req, supabase);

  const hash = hashDeviceToken(token);
  const hit = cache.get(hash);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const { data: dev, error } = await supabase
    .from("mobile_devices")
    .select("id,user_id,tenant_id,last_used_at,revoked_at")
    .eq("token_hash", hash)
    .maybeSingle();
  if (error || !dev || dev.revoked_at) return { error: "Device not authorized", status: 401 };

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", dev.user_id).maybeSingle();
  if (!profile) return { error: "Account not found", status: 403 };
  if (profile.is_active === false) return { error: "Profile is inactive", status: 403 };
  const block = await accessBlock(supabase, profile);
  if (block && block !== MUST_CHANGE_MSG) return { error: block, status: 403 };

  const value = { user: { id: String(dev.user_id) }, profile, status: 200, device_id: dev.id };
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(hash, { at: Date.now(), value });

  const last = dev.last_used_at ? new Date(dev.last_used_at).getTime() : 0;
  if (Date.now() - last > 10 * 60_000) {
    await supabase.from("mobile_devices").update({ last_used_at: new Date().toISOString() }).eq("id", dev.id);
  }
  return value;
}

export function forgetDeviceToken(token) {
  cache.delete(hashDeviceToken(token));
}
