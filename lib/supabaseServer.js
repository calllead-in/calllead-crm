import { accessBlock, MUST_CHANGE_MSG } from "@/lib/accountSecurity.server";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "./supabaseConfig";

// Cache resolved caller auth per incoming Request object so multiple helpers
// during the same request never repeat auth.getUser + profiles lookups.
const requestCallerCache = new WeakMap();

// Speed: one page load fires 5-8 API calls with the SAME login token. Without
// this, each of them repeats "verify token" + "load profile" (2 round trips to
// Supabase) before doing any real work. Successful lookups are kept for a few
// seconds, and identical lookups happening at the same moment share one query.
// Failures are never cached. Trade-off: a role change or deactivation can take
// up to CALLER_CACHE_TTL_MS to be noticed.
const CALLER_CACHE_TTL_MS = 20 * 1000;
const CALLER_CACHE_MAX = 500;
const callerCache = new Map(); // tokenHash -> { at, value }
const callerInflight = new Map(); // tokenHash -> Promise

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// No database, auth or storage call may hang a request for ever.
const SUPABASE_TIMEOUT_MS = Number(process.env.SUPABASE_TIMEOUT_MS) || 30000;

function timedFetch(input, init = {}) {
  const timeout = AbortSignal.timeout(SUPABASE_TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal, cache: "no-store" });
}

let cachedAdminClient = null;
let cachedAdminKey = "";

export function getServiceSupabase() {
  const url =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    supabaseConfig?.url ||
    "";

  const secretKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    supabaseConfig?.secretKey ||
    "";

  if (!url || !secretKey) {
    throw new Error(
      "Missing SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) or SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY in server environment"
    );
  }

  const cacheKey = `${url}::${secretKey}`;
  if (cachedAdminClient && cachedAdminKey === cacheKey) {
    return cachedAdminClient;
  }

  cachedAdminClient = createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    // Next.js 14 caches every server-side fetch (including Supabase reads) in its Data Cache, so a list query kept
    // returning the same old rows until the next deployment cleared it. Always read live data.
    global: { fetch: timedFetch },
  });
  cachedAdminKey = cacheKey;
  return cachedAdminClient;
}

export const getSupabaseServerClient = getServiceSupabase;

export function extractBearerToken(req) {
  const authHeader =
    req?.headers?.get?.("authorization") ||
    req?.headers?.get?.("Authorization") ||
    "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
}

async function lookupCaller(client, token) {
  const { data: userData, error: userErr } = await client.auth.getUser(token);
  if (userErr || !userData?.user) {
    return { error: "Invalid or expired session", status: 401 };
  }

  const { data: profile, error: profErr } = await client
    .from("profiles")
    .select("*")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (profErr) {
    console.error("[auth] profile lookup failed:", profErr.message);
    return { error: "Could not verify your account. Please sign in again.", status: 403 };
  }

  if (!profile) {
    return { error: "Account not found.", status: 403 };
  }

  if (profile.is_active === false) {
    return { error: "Your account is inactive. Please contact your administrator.", status: 403 };
  }

  const block = await accessBlock(client, profile);
  if (block && block !== MUST_CHANGE_MSG) return { error: block, status: 403 };

  return { user: userData.user, profile, status: 200, mustChange: block === MUST_CHANGE_MSG };
}

export async function getCallerProfile(req, supabaseAdmin = null) {
  const client = supabaseAdmin || getServiceSupabase();

  if (req && typeof req === "object" && requestCallerCache.has(req)) {
    return requestCallerCache.get(req);
  }

  const remember = (value) => {
    // Until the password is changed, only the sign-in routes (/api/auth/...) work.
    const authRoute = String(req?.url || "").includes("/api/auth/");
    const res = value?.mustChange && !authRoute ? { error: MUST_CHANGE_MSG, status: 403 } : value;
    if (req && typeof req === "object") requestCallerCache.set(req, res);
    return res;
  };

  const token = extractBearerToken(req);
  if (!token) {
    return remember({ error: "Missing bearer token", status: 401 });
  }

  const key = hashToken(token);
  const now = Date.now();

  const hit = callerCache.get(key);
  if (hit && now - hit.at < CALLER_CACHE_TTL_MS) {
    return remember(hit.value);
  }

  let pending = callerInflight.get(key);
  if (!pending) {
    pending = lookupCaller(client, token)
      .then((res) => {
        if (res.status === 200) {
          if (callerCache.size >= CALLER_CACHE_MAX) {
            // drop expired entries, then the oldest one if still full
            for (const [k, v] of callerCache) {
              if (Date.now() - v.at >= CALLER_CACHE_TTL_MS) callerCache.delete(k);
            }
            if (callerCache.size >= CALLER_CACHE_MAX) {
              callerCache.delete(callerCache.keys().next().value);
            }
          }
          callerCache.set(key, { at: Date.now(), value: res });
        }
        return res;
      })
      .finally(() => {
        callerInflight.delete(key);
      });
    callerInflight.set(key, pending);
  }

  return remember(await pending);
}
