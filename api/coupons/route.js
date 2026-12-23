import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { normalizeCouponCode } from "@/lib/coupons";

export const dynamic = "force-dynamic";

// Super Admin only (platform admin).
async function requireSuperAdmin(req) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return { error: NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 }) };
  }
  if (String(caller.profile.role || "").trim().toLowerCase() !== "super_admin") {
    return { error: NextResponse.json({ error: "Only the Super Admin can manage coupons." }, { status: 403 }) };
  }
  return { supabase, caller };
}

// "YYYY-MM-DD" (India time) -> ISO; start of day for valid_from, end of day for valid_till.
function istDate(v, endOfDay) {
  const raw = String(v || "").trim();
  if (!raw) return { value: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { error: "Dates must be valid." };
  const d = new Date(`${raw}T${endOfDay ? "23:59:59" : "00:00:00"}+05:30`);
  return Number.isNaN(d.getTime()) ? { error: "Dates must be valid." } : { value: d.toISOString() };
}

function friendly(error) {
  const m = String(error?.message || "");
  if (/does not exist|schema cache/i.test(m)) return "Run supabase/migrations/20261219_03_coupons.sql first.";
  if (/coupons_code_upper_uidx|duplicate key/i.test(m)) return "A coupon with this code already exists.";
  return m || "Request failed.";
}

export async function GET(req) {
  const auth = await requireSuperAdmin(req);
  if (auth.error) return auth.error;
  const { supabase } = auth;
  const { data: coupons, error } = await supabase.from("coupons").select("*").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: friendly(error) }, { status: 400 });

  const ids = (coupons || []).map((c) => c.id);
  const used = new Map();
  if (ids.length) {
    const { data: reds } = await supabase
      .from("coupon_redemptions")
      .select("coupon_id, status")
      .in("coupon_id", ids);
    for (const r of reds || []) if (r.status === "applied") used.set(r.coupon_id, (used.get(r.coupon_id) || 0) + 1);
  }
  const tenantIds = [...new Set((coupons || []).map((c) => c.tenant_id).filter(Boolean))];
  const names = new Map();
  if (tenantIds.length) {
    const { data: ts } = await supabase.from("tenants").select("id, name").in("id", tenantIds);
    for (const t of ts || []) names.set(t.id, t.name);
  }
  return NextResponse.json({
    ok: true,
    coupons: (coupons || []).map((c) => ({ ...c, used_count: used.get(c.id) || 0, tenant_name: c.tenant_id ? names.get(c.tenant_id) || "" : "" })),
  });
}

export async function POST(req) {
  const auth = await requireSuperAdmin(req);
  if (auth.error) return auth.error;
  const { supabase, caller } = auth;
  const b = await req.json().catch(() => ({}));

  const code = normalizeCouponCode(b.code);
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
    return NextResponse.json({ error: "Code must be 3-32 letters, numbers, - or _." }, { status: 400 });
  }
  const value = Number(b.value);
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    return NextResponse.json({ error: "Discount must be a whole percent from 1 to 100." }, { status: 400 });
  }
  let cap = null;
  if (b.max_discount_rupees !== undefined && b.max_discount_rupees !== null && String(b.max_discount_rupees).trim() !== "") {
    cap = Number(b.max_discount_rupees);
    if (!Number.isInteger(cap) || cap < 1) return NextResponse.json({ error: "Maximum discount must be a whole rupee amount." }, { status: 400 });
  }
  const from = istDate(b.valid_from, false);
  const till = istDate(b.valid_till, true);
  if (from.error || till.error) return NextResponse.json({ error: from.error || till.error }, { status: 400 });
  if (from.value && till.value && from.value > till.value) return NextResponse.json({ error: "Valid till must be after valid from." }, { status: 400 });
  let maxUses = null;
  if (b.max_uses !== undefined && b.max_uses !== null && String(b.max_uses).trim() !== "") {
    maxUses = Number(b.max_uses);
    if (!Number.isInteger(maxUses) || maxUses < 1) return NextResponse.json({ error: "Max uses must be a whole number of 1 or more." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("coupons")
    .insert({
      code,
      description: String(b.description || "").trim().slice(0, 200) || null,
      discount_type: "percent",
      value,
      max_discount_rupees: cap,
      valid_from: from.value,
      valid_till: till.value,
      max_uses: maxUses,
      one_per_tenant: b.one_per_tenant !== false,
      tenant_id: b.tenant_id || null,
      ...(b.show_in_banner === true ? { show_in_banner: true } : {}),
      active: true,
      created_by: caller.profile.id || null,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: friendly(error) }, { status: 400 });
  return NextResponse.json({ ok: true, coupon: data });
}

// Edit limits / switch on or off. Code and percent are fixed once created (make a new coupon instead).
export async function PATCH(req) {
  const auth = await requireSuperAdmin(req);
  if (auth.error) return auth.error;
  const { supabase } = auth;
  const b = await req.json().catch(() => ({}));
  if (!b.id) return NextResponse.json({ error: "Coupon id is required." }, { status: 400 });

  const patch = {};
  if (typeof b.active === "boolean") patch.active = b.active;
  if (typeof b.one_per_tenant === "boolean") patch.one_per_tenant = b.one_per_tenant;
  if (typeof b.show_in_banner === "boolean") patch.show_in_banner = b.show_in_banner;
  if ("description" in b) patch.description = String(b.description || "").trim().slice(0, 200) || null;
  if ("tenant_id" in b) patch.tenant_id = b.tenant_id || null;
  if ("valid_from" in b) { const d = istDate(b.valid_from, false); if (d.error) return NextResponse.json({ error: d.error }, { status: 400 }); patch.valid_from = d.value; }
  if ("valid_till" in b) { const d = istDate(b.valid_till, true); if (d.error) return NextResponse.json({ error: d.error }, { status: 400 }); patch.valid_till = d.value; }
  if ("max_discount_rupees" in b) {
    if (b.max_discount_rupees === null || String(b.max_discount_rupees).trim() === "") patch.max_discount_rupees = null;
    else {
      const n = Number(b.max_discount_rupees);
      if (!Number.isInteger(n) || n < 1) return NextResponse.json({ error: "Maximum discount must be a whole rupee amount." }, { status: 400 });
      patch.max_discount_rupees = n;
    }
  }
  if ("max_uses" in b) {
    if (b.max_uses === null || String(b.max_uses).trim() === "") patch.max_uses = null;
    else {
      const n = Number(b.max_uses);
      if (!Number.isInteger(n) || n < 1) return NextResponse.json({ error: "Max uses must be a whole number of 1 or more." }, { status: 400 });
      patch.max_uses = n;
    }
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "Nothing to update." }, { status: 400 });

  const { data, error } = await supabase.from("coupons").update(patch).eq("id", b.id).select("*").single();
  if (error) return NextResponse.json({ error: friendly(error) }, { status: 400 });
  return NextResponse.json({ ok: true, coupon: data });
}

// Only a coupon nobody has used can be deleted; otherwise switch it off.
export async function DELETE(req) {
  const auth = await requireSuperAdmin(req);
  if (auth.error) return auth.error;
  const { supabase } = auth;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Coupon id is required." }, { status: 400 });
  const { count } = await supabase.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", id);
  if ((count || 0) > 0) return NextResponse.json({ error: "This coupon has been used. Switch it off instead of deleting it." }, { status: 409 });
  const { error } = await supabase.from("coupons").delete().eq("id", id);
  if (error) return NextResponse.json({ error: friendly(error) }, { status: 400 });
  return NextResponse.json({ ok: true });
}
