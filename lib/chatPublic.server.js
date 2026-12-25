import { cached, redisOn } from "@/lib/redis";
import { NextResponse } from "next/server";
import crypto from "crypto";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { SITE } from "@/lib/siteConfig";
import { rateLimit, clientIp, memoryLimit } from "@/lib/rateLimit";

// Same names as before, so chat routes keep importing them from here.
export { rateLimit, clientIp };

// Shared by the public (visitor-facing) chat routes: tenant lookup by public key,
// website allow-list, CORS and rate limiting. Visitors never touch the database directly.

const KEY_RE = /^[A-Za-z0-9_]{8,80}$/;

export function cleanKey(v) {
  const k = String(v || "").trim();
  return KEY_RE.test(k) ? k : "";
}

function hostOf(url) {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return "";
  }
}

function requestOrigin(req) {
  const o = req.headers.get("origin");
  if (o && o !== "null") return o;
  const ref = req.headers.get("referer");
  if (ref) {
    try {
      return new URL(ref).origin;
    } catch {
      /* ignore */
    }
  }
  return "";
}

function originAllowed(req, origin, domains) {
  if (!origin) return true; // same-origin GETs and server tools send no Origin
  const host = hostOf(origin);
  if (!host) return false;
  const own = new Set([hostOf(SITE.url), String(req.headers.get("host") || "").toLowerCase()].filter(Boolean));
  if (own.has(host)) return true;
  const list = Array.isArray(domains) ? domains : [];
  if (!list.length) return true; // empty list = any website
  const bare = host.replace(/^www\./, "");
  return list.some((d) => {
    const dom = String(d || "").toLowerCase();
    return dom && (host === dom || bare === dom || bare.endsWith(`.${dom}`));
  });
}

function corsHeaders(origin) {
  if (!origin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function preflight(req) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(requestOrigin(req)) });
}

export function reply(req, body, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { ...corsHeaders(requestOrigin(req)), "Cache-Control": "no-store" },
  });
}

/** Validates the public key, that chat is on, and that the calling website is allowed. */
export async function publicContext(req, rawKey) {
  const key = cleanKey(rawKey);
  if (!key) return { error: reply(req, { error: "Chat is not available." }, 404) };
  const supabase = getServiceSupabase();
  const { data: settings, error } = await supabase
    .from("chat_settings")
    .select("tenant_id, enabled, project_id, bot_name, greeting, theme_color, allowed_domains, ask_email, no_agent_message")
    .eq("public_key", key)
    .maybeSingle();
  if (error || !settings || !settings.enabled) return { error: reply(req, { error: "Chat is not available." }, 404) };
  if (!originAllowed(req, requestOrigin(req), settings.allowed_domains)) {
    return { error: NextResponse.json({ error: "This website is not allowed to use this chat." }, { status: 403 }) };
  }
  return { supabase, settings, tenantId: settings.tenant_id, key };
}

export function newVisitorToken() {
  return crypto.randomBytes(24).toString("hex");
}
export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}
export function sameHash(a, b) {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

/** A few example questions to show the visitor: the company's first FAQs, skipping one- and two-word entries like "Hi" or "Thank you". */
export function exampleQuestions(faqs, n = 4) {
  return (faqs || [])
    .map((f) => String(f.question || "").trim())
    .filter((q) => q.split(/\s+/).length >= 3)
    .slice(0, n);
}

/** Memory-only limiter for very frequent calls (typeahead), so they never cost a database write. */
export function quickLimit(key, max, windowSec) {
  return memoryLimit(`q:${key}`, max, windowSec);
}

export const faqCacheKey = (tenantId) => `faqs:${tenantId}`;

async function loadActiveFaqs(supabase, tenantId) {
  const { data, error } = await supabase
    .from("chat_faqs")
    .select("id, question, answer, keywords, is_active, sort_order")
    .eq("tenant_id", tenantId)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .limit(500);
  return error ? null : data || [];
}

const faqCache = new Map();
/** Active FAQs for a company, kept for 20 seconds so typing suggestions stay fast. */
export async function getActiveFaqs(supabase, tenantId) {
  // With Redis the copy is shared by all instances and cleared when FAQs are edited.
  if (redisOn()) return cached(faqCacheKey(tenantId), 60, () => loadActiveFaqs(supabase, tenantId));
  const hit = faqCache.get(tenantId);
  if (hit && Date.now() - hit.at < 20000) return hit.faqs;
  const data = await loadActiveFaqs(supabase, tenantId);
  if (!data) return null;
  faqCache.set(tenantId, { at: Date.now(), faqs: data });
  if (faqCache.size > 500) faqCache.clear();
  return data;
}
