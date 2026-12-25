import test from "node:test";
import assert from "node:assert/strict";
import { NextResponse } from "next/server";
import { withIdempotency } from "@/lib/idempotency";

const rows = new Map();
globalThis.__db = {
  from: () => ({
    insert: async (r) => rows.has(r.key)
      ? { error: { code: "23505" } }
      : (rows.set(r.key, { ...r, created_at: new Date().toISOString() }), { error: null }),
    select: () => ({ eq: (_, key) => ({ maybeSingle: async () => ({ data: rows.get(key) || null }) }) }),
    update: (patch) => ({ eq: async (_, key) => Object.assign(rows.get(key), patch) }),
    delete: () => ({ eq: async (_, key) => rows.delete(key), lt: async () => {} }),
  }),
};

let runs = 0;
let status = 201;
const post = withIdempotency("t", async () => NextResponse.json({ run: ++runs }, { status }));
const call = (key, body = "{}", auth = "Bearer a") =>
  post(new Request("https://app.test/api/x", { method: "POST", body, headers: { authorization: auth, ...(key ? { "idempotency-key": key } : {}) } }));

test("same key replays the first answer without running again", async () => {
  const first = await (await call("k1")).json();
  const second = await call("k1");
  assert.deepEqual(await second.json(), first);
  assert.equal(second.headers.get("idempotency-replayed"), "true");
});

test("same key with another body is refused; another caller is separate", async () => {
  assert.equal((await call("k1", '{"a":2}')).status, 422);
  const before = runs;
  await call("k1", "{}", "Bearer b");
  assert.equal(runs, before + 1);
});

test("failures are not remembered, and no key means no guard", async () => {
  status = 400;
  await call("k2");
  status = 201;
  assert.equal((await call("k2")).status, 201);
  const before = runs;
  await call(null);
  await call(null);
  assert.equal(runs, before + 2);
});
