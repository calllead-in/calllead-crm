// Shared rate limiter. Counts in the database table chat_rate_events (so it works across serverless
// instances) and falls back to per-instance memory if the table is missing or the database is unreachable.
//
//   if (!(await rateLimit(supabase, `signup:${clientIp(req)}`, 20, 600))) return tooManyRequests();
import crypto from "crypto";
import { NextResponse } from "next/server";
import { securityEvent } from "@/lib/securityLog";
import { redis } from "@/lib/redis";

export function clientIp(req) {
  const xf = String(req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  return xf || req.headers.get("x-real-ip") || "unknown";
}

const memory = new Map();
/** Memory-only limiter (per server instance). Used directly for very frequent calls such as typeahead. */
export function memoryLimit(key, max, windowSec) {
  const now = Date.now();
  const arr = (memory.get(key) || []).filter((t) => now - t < windowSec * 1000);
  if (arr.length >= max) {
    memory.set(key, arr);
    return false;
  }
  arr.push(now);
  memory.set(key, arr);
  if (memory.size > 5000) memory.clear();
  return true;
}

/** Returns true when the request is allowed. */
export async function rateLimit(supabase, rawKey, max, windowSec) {
  const key = crypto.createHash("sha256").update(String(rawKey)).digest("hex").slice(0, 32);
  let allowed;
  // Redis (when configured) counts atomically in a fixed window.
  const counted = await redis(["SET", `rl:${key}`, 0, "EX", windowSec, "NX"], ["INCR", `rl:${key}`]);
  if (counted) {
    allowed = Number(counted[1]) <= max;
    if (!allowed) securityEvent("rate_limited", { key: key.slice(0, 8), max, windowSec });
    return allowed;
  }
  try {
    const since = new Date(Date.now() - windowSec * 1000).toISOString();
    const { count, error } = await supabase
      .from("chat_rate_events")
      .select("id", { count: "exact", head: true })
      .eq("rate_key", key)
      .gte("created_at", since);
    if (error) throw error;
    if ((count || 0) >= max) {
      allowed = false;
    } else {
      const ins = await supabase.from("chat_rate_events").insert({ rate_key: key });
      if (ins.error) throw ins.error;
      if (Math.random() < 0.02) {
        await supabase.from("chat_rate_events").delete().lt("created_at", new Date(Date.now() - 86400000).toISOString());
      }
      allowed = true;
    }
  } catch {
    allowed = memoryLimit(key, max, windowSec);
  }
  if (!allowed) securityEvent("rate_limited", { key: key.slice(0, 8), max, windowSec });
  return allowed;
}

export function tooManyRequests(retryAfterSec = 60) {
  return NextResponse.json(
    { error: "Too many requests. Please wait a little and try again." },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
  );
}
