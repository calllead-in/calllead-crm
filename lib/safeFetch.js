// Outbound calls from the server: fixed host allow-list (SSRF guard), no redirects, hard timeout,
// careful retries and a per-host circuit breaker.
import { createBreaker, resilientRequest } from "@/lib/resilience";

const ALLOWED_HOSTS = new Set([
  "api.brevo.com",
  "fcm.googleapis.com",
  "oauth2.googleapis.com",
  "www.googleapis.com",
  "accounts.google.com",
]);
// Asking for a token again has no side effect.
const REPEATABLE_HOSTS = new Set(["oauth2.googleapis.com", "accounts.google.com"]);
const breakers = new Map();

export function safeFetch(input, init = {}, timeoutMs = 10000) {
  const url = new URL(input);
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.has(url.hostname)) {
    return Promise.reject(new Error(`Outbound host not allowed: ${url.hostname}`));
  }
  if (!breakers.has(url.hostname)) breakers.set(url.hostname, createBreaker());
  const method = String(init.method || "GET").toUpperCase();
  const idempotent = method === "GET" || method === "HEAD" || REPEATABLE_HOSTS.has(url.hostname);
  return resilientRequest(
    // A fresh timeout for every attempt.
    () => fetch(url, { ...init, redirect: "error", signal: init.signal || AbortSignal.timeout(timeoutMs) }),
    { idempotent, retries: init.signal ? 0 : idempotent ? 2 : 1, breaker: breakers.get(url.hostname) }
  );
}
