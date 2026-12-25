import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { jobHeaders } from "@/lib/queue";

const data = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STUBS = {
  "@/lib/reportSchedule": data("export const isDue = () => true;"),
  "@/lib/reportEmail.server": data("export const runSchedule = async () => { globalThis.__sent += 1; return { ok: true }; };"),
};
registerHooks({ resolve: (s, c, next) => (STUBS[s] ? { url: STUBS[s], shortCircuit: true } : next(s, c)) });

const query = { eq: () => query, order: () => query, limit: async () => ({ data: [{ id: "r1" }] }), maybeSingle: async () => ({ data: { id: "r1" } }) };
globalThis.__db = { from: () => ({ select: () => query }) };

test("report cron sends directly without a queue, and a job needs its own signature", async () => {
  process.env.CRON_SECRET = "cron";
  delete process.env.QSTASH_TOKEN;
  globalThis.__sent = 0;
  const { GET } = await import("@/app/api/cron/report-emails/route");
  const url = "https://app.test/api/cron/report-emails";
  const all = await GET(new Request(url, { headers: { authorization: "Bearer cron" } }));
  assert.deepEqual(await all.json(), { sent: 1, failed: 0, left: 0, queued: 0 });
  assert.equal((await GET(new Request(`${url}?job=r1`))).status, 401);
  assert.equal((await GET(new Request(`${url}?job=r1`, { headers: jobHeaders("report-email:r1", "cron") }))).status, 200);
  assert.equal(globalThis.__sent, 2);
});
