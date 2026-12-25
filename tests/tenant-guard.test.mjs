import test from "node:test";
import assert from "node:assert/strict";
import { denyForeignRecords, denyForeignCampaign } from "@/lib/projectGuard";

const id = "11111111-1111-4111-8111-111111111111";
const db = (tenant, error = null) => ({
  from: () => ({
    select: () => ({
      in: async () => ({ data: [{ tenant_id: tenant }], error }),
      eq: () => ({ maybeSingle: async () => ({ data: tenant ? { tenant_id: tenant } : null }) }),
    }),
  }),
});
const user = { role: "tenant_admin", tenant_id: "a" };

test("records: own tenant passes, another tenant is 403", async () => {
  assert.equal(await denyForeignRecords(db("a"), user, "leads", [id]), null);
  assert.equal((await denyForeignRecords(db("b"), user, "leads", [id])).status, 403);
});

test("records: a failed lookup does not let the request through", async () => {
  assert.equal((await denyForeignRecords(db("a", { message: "x" }), user, "leads", [id])).status, 500);
});

test("campaign: foreign or unknown is 403, super admin passes", async () => {
  assert.equal((await denyForeignCampaign(db("b"), user, id)).status, 403);
  assert.equal((await denyForeignCampaign(db(null), user, id)).status, 403);
  assert.equal(await denyForeignCampaign(db("b"), { role: "super_admin" }, id), null);
});
