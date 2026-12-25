import test from "node:test";
import assert from "node:assert/strict";
import { getLeadSourceLabel, getUploadTypeLabel } from "../lib/leadOrigin.js";
import { canOwnLeads } from "../lib/leadAssignee.js";
import { getTenantSampleUserIds } from "../lib/leadSampleHelpers.js";

test("upload type has four values and is separate from lead source", () => {
  assert.equal(getUploadTypeLabel({ lead_origin: "api", source: "Website" }), "API");
  assert.equal(getUploadTypeLabel({ lead_origin: "chat" }), "Website Chat");
  assert.equal(getUploadTypeLabel({ source: "csv_import" }), "CSV");
  assert.equal(getUploadTypeLabel({}), "Manual");
});

test("the Lead Source field wins over the source column", () => {
  assert.equal(getLeadSourceLabel({ source: "api", custom_fields: { lead_source: "Referral" } }), "Referral");
  assert.equal(getLeadSourceLabel({ source: "api" }), "api");
  assert.equal(getLeadSourceLabel({ source: "manual" }), "Direct / Unknown");
});

test("admins never own leads and never appear in the sample file", () => {
  assert.equal(canOwnLeads("tenant_admin"), false);
  assert.equal(canOwnLeads("agent"), true);
  const admin = { user_id: "boss", role: "tenant_admin" };
  assert.deepEqual(getTenantSampleUserIds([admin]), { firstUserId: "", secondUserId: "" });
  assert.deepEqual(getTenantSampleUserIds([admin, { user_id: "a1", role: "agent" }]), { firstUserId: "a1", secondUserId: "a1" });
  assert.deepEqual(
    getTenantSampleUserIds([admin, { user_id: "a1", role: "agent" }, { user_id: "a2", role: "agent" }]),
    { firstUserId: "a1", secondUserId: "a2" }
  );
});
