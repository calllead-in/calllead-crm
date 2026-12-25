// Optional Upstash QStash hand-off for slow jobs. Off unless QSTASH_TOKEN and an https app URL are set.
// CRON_SECRET is never sent to the queue: each job carries its own short-lived signature.
import crypto from "crypto";
import { secureEqual } from "@/lib/secureCompare";

const appUrl = () => String(process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
const queueUrl = () => String(process.env.QSTASH_URL || "https://qstash.upstash.io").replace(/\/+$/, "");

export const queueOn = () =>
  Boolean(process.env.QSTASH_TOKEN) && appUrl().startsWith("https://") && /^https:\/\/[\w.-]+\.upstash\.io$/.test(queueUrl());

const sign = (job, expires, secret) => crypto.createHmac("sha256", secret).update(`${job}.${expires}`).digest("hex");

export function jobHeaders(job, secret, ttlSec = 900) {
  const expires = String(Math.floor(Date.now() / 1000) + ttlSec);
  return { "x-job-expires": expires, "x-job-token": sign(job, expires, secret) };
}

export function verifyJob(req, job, secret) {
  const expires = req.headers.get("x-job-expires") || "";
  if (!secret || !(Number(expires) > Date.now() / 1000)) return false;
  return secureEqual(req.headers.get("x-job-token"), sign(job, expires, secret));
}

/**
 * Asks QStash to call GET <app><path> once.
 * "queued": accepted. "rejected": refused, safe to run the job here. "unknown": no answer, do not run it twice.
 */
export async function enqueueGet({ path, headers = {}, dedupeId }) {
  if (!queueOn()) return "rejected";
  const forwarded = Object.fromEntries(Object.entries(headers).map(([k, v]) => [`Upstash-Forward-${k}`, v]));
  try {
    const res = await fetch(`${queueUrl()}/v2/publish/${appUrl()}${path}`, {
      method: "POST",
      headers: {
        ...forwarded,
        Authorization: `Bearer ${process.env.QSTASH_TOKEN}`,
        "Upstash-Method": "GET",
        "Upstash-Retries": "0", // an automatic retry could send the same email twice
        ...(dedupeId ? { "Upstash-Deduplication-Id": dedupeId } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    return res.ok ? "queued" : "rejected";
  } catch {
    return "unknown";
  }
}
