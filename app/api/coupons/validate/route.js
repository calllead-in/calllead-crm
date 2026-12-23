import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { computeLicenseQuote } from "@/lib/pricing";
import { checkCoupon, couponLabel } from "@/lib/coupons";
import { rateLimit, tooManyRequests } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const REQUEST_ROLES = new Set(["super_admin", "tenant_admin", "admin", "billing", "billing_admin"]);

// The coupon advertised inside the portal. Change this code for the next campaign.
const BANNER_CODE = "NEWYEAR2027";

// Offer for the portal banner: company admins only, and only while they can still use the coupon.
export async function GET(req) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 });
  }
  const role = String(caller.profile.role || "").trim().toLowerCase();
  const tenantId = caller.profile.tenant_id;
  if (!["tenant_admin", "admin"].includes(role) || !tenantId) return NextResponse.json({ offer: null });

  const res = await checkCoupon(supabase, { code: BANNER_CODE, tenantId, quote: {} });
  if (res.error) return NextResponse.json({ offer: null });
  const c = res.coupon;
  return NextResponse.json({
    offer: { code: c.code, label: couponLabel(c), max_uses: c.max_uses, valid_till: c.valid_till },
  });
}

// Preview only: tells the payment form what a coupon would do. Nothing is saved or used here.
export async function POST(req) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 });
  }
  const role = String(caller.profile.role || "").trim().toLowerCase();
  if (!REQUEST_ROLES.has(role)) return NextResponse.json({ error: "Not authorized." }, { status: 403 });

  // Stops people guessing coupon codes: 30 checks per 10 minutes per user.
  if (!(await rateLimit(supabase, `coupon:${caller.profile.id}`, 30, 600))) return tooManyRequests(600);

  const b = await req.json().catch(() => ({}));
  const isGlobal = role === "super_admin" || ((role === "billing" || role === "billing_admin") && !caller.profile.tenant_id);
  const tenantId = isGlobal ? b.tenant_id || caller.profile.tenant_id || null : caller.profile.tenant_id || null;
  if (!tenantId) return NextResponse.json({ error: "Choose a tenant first." }, { status: 400 });

  const q = computeLicenseQuote(Number(b.seats_added ?? b.users_count ?? 1), Number(b.months ?? 1));
  const quote = { seats: q.users, duration_days: q.durationDays, subtotal_paise: Math.round(q.totalAmount * 100) };
  const res = await checkCoupon(supabase, { code: b.code, tenantId, quote });
  if (res.error) return NextResponse.json({ ok: false, error: res.error }, { status: 200 });
  return NextResponse.json({
    ok: true,
    coupon: { code: res.coupon.code, label: couponLabel(res.coupon), description: res.coupon.description || "" },
    effect: res.effect,
  });
}
