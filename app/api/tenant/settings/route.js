import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { safeMsg } from "@/lib/apiError";

export const dynamic = "force-dynamic";

const MAX_LOGO_CHARS = 150000; // about 110 KB of image
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const UUID_RE = /^[0-9a-f-]{36}$/i;
const MIGRATION = "Run supabase/migrations/20261229_01_tenant_logo.sql first.";
const fail = (error, status = 400) => NextResponse.json({ error }, { status });
const friendly = (error) => (/logo_data/.test(error?.message || "") ? MIGRATION : safeMsg(error, "Request failed."));

// Company admins: their own company only. Super Admin: the tenant picked in the header. Nobody else.
async function resolve(req, requestedTenantId) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) return { res: fail(caller?.error || "Unauthorized", caller?.status || 401) };
  const role = String(caller.profile.role || "").trim().toLowerCase();
  if (!["super_admin", "tenant_admin", "admin"].includes(role)) return { res: fail("Not authorized.", 403) };
  const tenantId = String((role === "super_admin" ? requestedTenantId : caller.profile.tenant_id) || "");
  if (!UUID_RE.test(tenantId)) return { res: fail("Choose a tenant first.") };
  return { supabase, tenantId };
}

export async function GET(req) {
  const a = await resolve(req, new URL(req.url).searchParams.get("tenant_id"));
  if (a.res) return a.res;
  const { data, error } = await a.supabase.from("tenants").select("name, logo_data").eq("id", a.tenantId).maybeSingle();
  if (error) return fail(friendly(error));
  if (!data) return fail("Tenant not found.", 404);
  return NextResponse.json({ ok: true, name: data.name || "", logo_data: data.logo_data || "" });
}

export async function PATCH(req) {
  const body = await req.json().catch(() => ({}));
  const a = await resolve(req, body.tenant_id);
  if (a.res) return a.res;

  const patch = {};
  if (body.name !== undefined) {
    const name = String(body.name).trim().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 100) return fail("Company name must be 2 to 100 characters.");
    patch.name = name;
  }
  if (body.logo_data !== undefined) {
    const logo = String(body.logo_data || "");
    if (logo && (logo.length > MAX_LOGO_CHARS || !LOGO_RE.test(logo))) return fail("Logo must be a small PNG, JPG or WEBP image.");
    patch.logo_data = logo || null;
  }
  if (!Object.keys(patch).length) return fail("Nothing to update.");

  const { data, error } = await a.supabase.from("tenants").update(patch).eq("id", a.tenantId).select("id").maybeSingle();
  if (error) return fail(friendly(error));
  if (!data) return fail("Tenant not found.", 404);
  return NextResponse.json({ ok: true });
}
