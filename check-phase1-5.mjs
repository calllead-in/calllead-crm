// Checks whether the phase 1-5 changes are live. Creates and changes no data.
//
//   node check-phase1-5.mjs https://www.calllead.in
//
// Optional, to also test tenant webhook keys (the value of CALLLEAD_WEBHOOK_SECRET in Vercel):
//   macOS/Linux:  CALLS_SECRET="..." node check-phase1-5.mjs https://www.calllead.in
//   PowerShell:   $env:CALLS_SECRET="..."; node check-phase1-5.mjs https://www.calllead.in
import crypto from "node:crypto";

const base = String(process.argv[2] || "").replace(/\/+$/, "");
if (!/^https?:\/\//.test(base)) {
  console.log("Usage: node check-phase1-5.mjs https://www.calllead.in");
  process.exit(2);
}

let failed = 0;
const show = (state, name, note = "") => console.log(`${state.padEnd(5)} ${name}${note ? `  (${note})` : ""}`);

async function check(name, path, test, init) {
  try {
    const res = await fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(20000), ...init });
    const [ok, note] = await test(res);
    if (!ok) failed += 1;
    show(ok ? "PASS" : "FAIL", name, note);
  } catch (e) {
    failed += 1;
    show("FAIL", name, e.cause?.code || e.message);
  }
}

const timed = (expected) => (res) => {
  const header = res.headers.get("server-timing") || "";
  const ok = res.status === expected && header.includes("app;dur=");
  return [ok, `HTTP ${res.status}, timing ${header.includes("app;dur=") ? "present" : "missing"}`];
};
const status = (expected) => (res) => [res.status === expected, `HTTP ${res.status}, expected ${expected}`];

console.log(`\nChecking ${base}\n`);
console.log("New timing and logs (missing = new code is not deployed)");
await check("webhook", "/api/webhook", timed(200));
await check("leads, signed out", "/api/leads", timed(401));
await check("calls, signed out", "/api/calls", timed(401));
await check("reports, signed out", "/api/reports", timed(401));
await check("agent reports, signed out", "/api/reports/agents", timed(401));
await check("call export, signed out", "/api/calls/export", timed(401));

console.log("\nSecurity");
await check("old browser policy word removed", "/", (res) => {
  const policy = res.headers.get("permissions-policy") || "";
  return [Boolean(policy) && !policy.includes("interrupt-cohort"), policy ? "" : "header missing"];
});
await check("licence cron refuses a wrong secret", "/api/cron/license-expiry-reminders", status(401), { headers: { authorization: "Bearer wrong" } });
await check("report cron refuses a wrong secret", "/api/cron/report-emails", status(401), { headers: { authorization: "Bearer wrong" } });
await check("queued report job refuses no signature", "/api/cron/report-emails?job=x", status(401));
await check("calls webhook refuses a wrong secret", "/api/calls/webhook", status(401), {
  method: "POST",
  headers: { "content-type": "application/json", "x-calllead-secret": "wrong" },
  body: "{}",
});
await check("smaller logo is published", "/brand/calllead-logo.webp", (res) => [
  res.status === 200 && (res.headers.get("content-type") || "").includes("webp"),
  `HTTP ${res.status}`,
]);

console.log("\nTenant webhook key");
if (process.env.CALLS_SECRET) {
  // A made-up company and no phone number: an accepted key stops at "phone is required" (400).
  const tenant_id = crypto.randomUUID();
  const key = crypto.createHmac("sha256", process.env.CALLS_SECRET).update(tenant_id).digest("hex");
  await check("tenant key is accepted", "/api/calls/webhook", status(400), {
    method: "POST",
    headers: { "content-type": "application/json", "x-calllead-secret": key },
    body: JSON.stringify({ tenant_id }),
  });
} else {
  show("SKIP", "tenant key is accepted", "set CALLS_SECRET to run it");
}

console.log(`\n${failed ? `${failed} check(s) FAILED` : "All checks that ran PASSED"}`);
console.log(`
Check these by hand (the script cannot):
 1. GitHub > Actions > CI is green. This proves tests and build passed.
 2. Supabase SQL Editor, expect one row showing true, true:
      select to_regclass('public.idempotency_keys') is not null as table_exists,
             (select relrowsecurity from pg_class where oid = to_regclass('public.idempotency_keys')) as rls_on;
 3. Supabase SQL Editor: run supabase/tools/check_lockdown.sql. First two results empty, third false.
 4. Sign in, open Prospects and Reports. Both load as before.
 5. Agent saves one test call. It appears once in history.
 6. Vercel > Logs: search "event":"request". No phone numbers or tokens in those lines.
 7. Super admin > /system-check > send test email. It arrives once.
 8. Set a password of 7 characters for a test user. It is refused.
 9. Android app: receives a call alert from the laptop.
Only if you turned them on: Redis, QStash (report email arrives once), tracing, signed webhooks.
`);
process.exit(failed ? 1 : 0);
