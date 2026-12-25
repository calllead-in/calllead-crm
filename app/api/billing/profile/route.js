// Customer billing details (address, contact). Saved separately from KYC so editing them does not restart approval.
import { NextResponse } from "next/server";
import { safeMsg } from "@/lib/apiError";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const MAX = { billing_contact_name: 100, billing_email: 120, billing_phone: 10, billing_address: 300, billing_city: 80, billing_state: 80, billing_pincode: 6, business_type: 60, cin_udyam: 30, signatory_name: 100 };
const RULES = { billing_email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, billing_phone: /^[6-9]\d{9}$/, billing_pincode: /^[1-9]\d{5}$/ };
const fail = (error, status = 400) => NextResponse.json({ error }, { status });

async function auth(req, requested) {
  const admin = getServiceSupabase();
  const c = await getCallerProfile(req, admin);
  if (c.error) return { res: fail(c.error, c.status) };
  const role = c.profile.role;
  const staff = role === "super_admin" || (["billing", "billing_admin"].includes(role) && !c.profile.tenant_id);
  if (!staff && role !== "tenant_admin") return { res: fail("Not allowed.", 403) };
  const tenantId = staff ? requested || c.profile.tenant_id : c.profile.tenant_id;
  return tenantId ? { admin, tenantId } : { res: fail("Choose a tenant.") };
}

export async function GET(req) {
  const a = await auth(req, new URL(req.url).searchParams.get("tenant_id"));
  if (a.res) return a.res;
  const { data, error } = await a.admin.from("tenants").select(Object.keys(MAX).join(",")).eq("id", a.tenantId).maybeSingle();
  return error ? fail(safeMsg(error)) : NextResponse.json({ details: data || {} });
}

export async function PUT(req) {
  const body = await req.json().catch(() => ({}));
  const a = await auth(req, body.tenant_id);
  if (a.res) return a.res;
  const row = {};
  for (const [k, max] of Object.entries(MAX)) {
    const v = String(body[k] ?? "").replace(/\s+/g, " ").trim();
    const label = k.replace(/_/g, " ");
    if (v.length > max || (v && RULES[k] && !RULES[k].test(v))) return fail(`Check the ${label}.`);
    row[k] = v || null;
  }
  const { error } = await a.admin.from("tenants").update(row).eq("id", a.tenantId);
  return error ? fail(safeMsg(error)) : NextResponse.json({ ok: true });
}
