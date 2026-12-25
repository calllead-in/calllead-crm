import test from "node:test";
import assert from "node:assert/strict";
import { safeFetch } from "@/lib/safeFetch";
import { createBreaker, resilientRequest, CircuitOpenError } from "@/lib/resilience";

const reply = (status, headers) => new Response("x", { status, headers });
const sleep = async () => {};
const sequence = (...items) => {
  let n = 0;
  const send = async () => {
    const item = items[Math.min(n++, items.length - 1)];
    if (item instanceof Error) throw item;
    return reply(item);
  };
  return { send, calls: () => n };
};

test("unlisted hosts and plain http are blocked", async () => {
  for (const url of ["https://example.com/", "http://api.brevo.com/", "https://api.brevo.com.evil.test/", "https://169.254.169.254/"]) {
    await assert.rejects(safeFetch(url), /not allowed/);
  }
});

test("an email is not resent after a timeout or a 500", async () => {
  const timeout = sequence(Object.assign(new Error("t"), { name: "TimeoutError" }), 200);
  await assert.rejects(resilientRequest(timeout.send, { sleep }));
  assert.equal(timeout.calls(), 1);
  const failed = sequence(500, 200);
  assert.equal((await resilientRequest(failed.send, { sleep })).status, 500);
  assert.equal(failed.calls(), 1);
});

test("refused or never-sent requests are retried", async () => {
  const refused = sequence(429, 200);
  assert.equal((await resilientRequest(refused.send, { sleep })).status, 200);
  const unreachable = sequence(Object.assign(new Error("f"), { cause: { code: "ECONNREFUSED" } }), 200);
  assert.equal((await resilientRequest(unreachable.send, { sleep })).status, 200);
});

test("a long Retry-After is returned to the caller", async () => {
  let n = 0;
  const res = await resilientRequest(async () => { n += 1; return reply(429, { "retry-after": "60" }); }, { sleep });
  assert.equal(res.status, 429);
  assert.equal(n, 1);
});

test("breaker opens, allows one probe after the cooldown, then closes", async () => {
  let clock = 0;
  const breaker = createBreaker({ threshold: 2, cooldownMs: 100, now: () => clock });
  const down = sequence(500);
  await resilientRequest(down.send, { breaker, sleep });
  await resilientRequest(down.send, { breaker, sleep });
  await assert.rejects(resilientRequest(down.send, { breaker, sleep }), CircuitOpenError);
  assert.equal(down.calls(), 2);
  clock = 101;
  assert.equal(breaker.allow(), true);
  assert.equal(breaker.allow(), false);
  breaker.success();
  assert.equal(breaker.allow(), true);
});
