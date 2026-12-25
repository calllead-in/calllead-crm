import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { verifySignedWebhook } from "@/lib/webhookGuard";

// No rate-limit table in tests, so the replay guard uses its in-memory fallback.
globalThis.__db = { from() { throw new Error("no database"); } };
const hmac = (key, text) => crypto.createHmac("sha256", key).update(text).digest("hex");
const request = (secret, body, ts = Math.floor(Date.now() / 1000), extra = {}) =>
  new Request("https://app.test/api/calls/webhook", {
    method: "POST",
    body,
    headers: { "x-timestamp": String(ts), "x-signature": `sha256=${hmac(secret, `${ts}.${body}`)}`, ...extra },
  });

test("valid signature passes once, then counts as a replay", async () => {
  const body = '{"a":1}';
  const ts = Math.floor(Date.now() / 1000);
  assert.equal((await verifySignedWebhook(request("s", body, ts), body, "s", globalThis.__db, "t")).ok, true);
  assert.equal((await verifySignedWebhook(request("s", body, ts), body, "s", globalThis.__db, "t")).status, 409);
});

test("changed body, old timestamp and missing secret are refused", async () => {
  const old = Math.floor(Date.now() / 1000) - 3600;
  assert.equal((await verifySignedWebhook(request("s", "a"), "b", "s", globalThis.__db, "t")).status, 401);
  assert.equal((await verifySignedWebhook(request("s", "a", old), "a", "s", globalThis.__db, "t")).status, 401);
  assert.equal((await verifySignedWebhook(request("s", "a"), "a", "", globalThis.__db, "t")).status, 503);
});

test("calls webhook accepts a tenant-key signature, not another tenant's", async () => {
  process.env.CALLLEAD_WEBHOOK_SECRET = "shared";
  process.env.CALLS_WEBHOOK_REQUIRE_SIGNATURE = "true";
  const { POST } = await import("@/app/api/calls/webhook/route");
  // No phone, so an authorised request stops at field validation (400) before any database work.
  const body = JSON.stringify({ tenant_id: "tenant-a" });
  assert.equal((await POST(request(hmac("shared", "tenant-a"), body))).status, 400);
  assert.equal((await POST(request(hmac("shared", "tenant-b"), body))).status, 401);
});
