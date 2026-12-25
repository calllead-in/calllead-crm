import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { recordAdminActivity } from "@/lib/activityTracker";
import { COMPANY_FIELDS, getCompanyDetails, getCompanyOverrides, getCompanyDetailsAsync, getLogoPlaces } from "@/lib/companyDetails.server";
import { normalizeLogoPlaces } from "@/lib/brand";
import { COMPANY_CACHE_TAG } from "@/lib/companyPublic.server";

export const dynamic = "force-dynamic";

const MAX = { name: 120, proprietor: 120, address: 300, gstin: 15, pan: 10, email: 120, phone: 24, website: 160, billing_email: 120, sales_email: 120, admin_alert_email: 120 };

async function requireSuperAdmin(req) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return { error: NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 }) };
  }
  if (String(caller.profile.role || "").trim().toLowerCase() !== "super_admin") {
    return { error: NextResponse.json({ error: "Only the Super Admin can view or change company details." }, { status: 403 }) };
  }
  return { supabase, caller };
}

function validate(field, value) {
  if (!value) return "";
  if (field === "gstin" && !/^[0-9A-Z]{15}$/.test(value)) return "GSTIN must be 15 letters/digits.";
  if (field === "pan" && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(value)) return "PAN must look like ABCDE1234F.";
  if (field.endsWith("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Enter a valid email address.";
  if (field === "phone" && !/^[0-9+()\-\s]{5,24}$/.test(value)) return "Phone may contain only digits, spaces, + - ( ).";
  if (field === "website" && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(value)) return "Website must start with http:// or https://";
  return "";
}

// GET: what is saved, what the env vars give, and what is printed right now.
export async function GET(req) {
  try {
    const a = await requireSuperAdmin(req);
    if (a.error) return a.error;
    const saved = await getCompanyOverrides(a.supabase);
    return NextResponse.json({
      ok: true,
      saved,
      logo_places: await getLogoPlaces(a.supabase),
      env_defaults: getCompanyDetails(),
      effective: await getCompanyDetailsAsync(a.supabase),
    });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Failed to load company details.") }, { status: 500 });
  }
}

// PUT: body = any of the 8 fields. An empty value clears the saved value (falls back to the env var).
export async function PUT(req) {
  try {
    const a = await requireSuperAdmin(req);
    if (a.error) return a.error;
    const body = await req.json().catch(() => ({}));

    const row = { id: true, updated_by: a.caller.profile.id || null, updated_at: new Date().toISOString() };
    for (const f of COMPANY_FIELDS) {
      let v = String(body?.[f] ?? "").replace(/\s+/g, " ").trim();
      if (f === "gstin" || f === "pan") v = v.toUpperCase().replace(/\s/g, "");
      if (f === "website" && v && !/^https?:\/\//i.test(v)) v = `https://${v}`;
      if (v.length > MAX[f]) return NextResponse.json({ error: `${f} is too long (max ${MAX[f]} characters).` }, { status: 400 });
      const msg = validate(f, v);
      if (msg) return NextResponse.json({ error: msg, field: f }, { status: 400 });
      row[f] = v || null;
    }

    // Logo placement (optional in the body). If the logo_places column has not been added yet, the
    // company details still save and the response says the migration is pending.
    const wantsLogoPlaces = body?.logo_places && typeof body.logo_places === "object";
    let warning = "";
    let { error } = await a.supabase
      .from("company_settings")
      .upsert(wantsLogoPlaces ? { ...row, logo_places: normalizeLogoPlaces(body.logo_places) } : row, { onConflict: "id" });
    if (error && wantsLogoPlaces && /logo_places/i.test(error.message || "")) {
      warning = "Company details saved, but the logo options need supabase/migrations/20261220_01_logo_places.sql to be run first.";
      ({ error } = await a.supabase.from("company_settings").upsert(row, { onConflict: "id" }));
    }
    if (error) {
      const hint = /does not exist|schema cache/i.test(error.message || "") ? " Run supabase/stage7b_company_coupons_expiry.sql first." : "";
      return NextResponse.json({ error: `${safeMsg(error)}${hint}` }, { status: 400 });
    }

    try { revalidateTag(COMPANY_CACHE_TAG); } catch { /* cache refresh is best effort */ }
    await recordAdminActivity({
      supabaseClient: a.supabase,
      actor: a.caller.profile,
      category: "settings",
      action: "company_details_updated",
      entityType: "company_settings",
      entityName: "Company details",
      details: { fields: COMPANY_FIELDS.filter((f) => row[f]) },
    });

    const saved = await getCompanyOverrides(a.supabase);
    return NextResponse.json({
      ok: true,
      saved,
      logo_places: await getLogoPlaces(a.supabase),
      warning,
      effective: await getCompanyDetailsAsync(a.supabase),
    });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Failed to save company details.") }, { status: 500 });
  }
}
