import test from "node:test";
import assert from "node:assert/strict";
import { NextResponse } from "next/server";
import { scrub, format } from "@/lib/log";
import { withTiming, percentile } from "@/lib/timing";
import { jobHeaders, verifyJob, queueOn, enqueueGet } from "@/lib/queue";

test("phones, emails and tokens are removed; UUIDs are kept", () => {
  const id = "123e4567-e89b-12d3-a456-426614174000";
  const out = scrub(`lead ${id} +91 98765 43210 9876543210 a@b.co Bearer abc.def s2cd_abcdefgh12345 ?token=zzz`);
  assert.ok(out.includes(id));
  assert.doesNotMatch(out, /98765|43210|a@b\.co|abc\.def|s2cd_|zzz/);
  const line = format("info", "e", { phone: "9876543210", nested: { apiKey: "k", note: "call 9876543210" }, ms: 12 });
  assert.doesNotMatch(line, /9876543210|"k"/);
  assert.equal(JSON.parse(line).ms, 12);
});

test("timing adds a header and leaves the response alone", async () => {
  const res = await withTiming("t", async () => NextResponse.json({ ok: 1 }, { status: 201 }))(new Request("https://app.test/"));
  assert.equal(res.status, 201);
  assert.match(res.headers.get("server-timing"), /^app;dur=[\d.]+$/);
  assert.deepEqual(await res.json(), { ok: 1 });
  assert.equal(percentile(Array.from({ length: 100 }, (_, i) => i + 1), 95), 95);
});

test("queued job signature is tied to the job, and the queue is off by default", async () => {
  const req = new Request("https://app.test/", { headers: jobHeaders("job-1", "s") });
  assert.equal(verifyJob(req, "job-1", "s"), true);
  assert.equal(verifyJob(req, "job-2", "s"), false);
  assert.equal(verifyJob(new Request("https://app.test/", { headers: jobHeaders("job-1", "s", -10) }), "job-1", "s"), false);
  delete process.env.QSTASH_TOKEN;
  assert.equal(queueOn(), false);
  assert.equal(await enqueueGet({ path: "/x" }), "rejected");
});

test("internal errors are hidden from the caller and logged without personal data", async () => {
  const { safeMsg } = await import("@/lib/apiError");
  const seen = [];
  const original = console.error;
  console.error = (line) => seen.push(line);
  try {
    assert.doesNotMatch(safeMsg({ message: 'relation "x" failed for 9876543210', code: "42P01" }), /relation/);
  } finally {
    console.error = original;
  }
  assert.equal(seen.length, 1);
  assert.doesNotMatch(seen[0], /9876543210/);
});
