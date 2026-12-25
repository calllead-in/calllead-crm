// Optional Upstash Redis over REST (no extra package). Every helper returns null when Redis is
// not configured or not reachable, so callers keep their non-Redis behaviour.
const url = () => process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
const token = () => process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";

export const redisOn = () => url().startsWith("https://") && Boolean(token());

/** Runs commands in one round trip; returns their results, or null on any failure. */
export async function redis(...commands) {
  if (!redisOn()) return null;
  try {
    const res = await fetch(`${url().replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token()}` },
      body: JSON.stringify(commands),
      cache: "no-store",
      signal: AbortSignal.timeout(800),
    });
    if (!res.ok) return null;
    const out = await res.json();
    return out.some((r) => r.error) ? null : out.map((r) => r.result);
  } catch {
    return null;
  }
}

/** Read-through cache. Failed loads (null / undefined) are never stored. */
export async function cached(key, ttlSec, load) {
  const hit = await redis(["GET", key]);
  if (hit?.[0]) {
    try {
      return JSON.parse(hit[0]);
    } catch {
      /* unreadable entry: load again */
    }
  }
  const value = await load();
  if (value !== null && value !== undefined) await redis(["SET", key, JSON.stringify(value), "EX", ttlSec]);
  return value;
}

export const uncache = (key) => redis(["DEL", key]);
