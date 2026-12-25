import { NextResponse } from "next/server";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { safeMsg } from "@/lib/apiError";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { computeLicenseQuote } from "@/lib/pricing";
import { checkCoupon, couponLabel, couponRuleError } from "@/lib/coupons";
import { rateLimit, tooManyRequests } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const REQUEST_ROLES = new Set(["super_admin", "tenant_admin", "admin", "billing", "billing_admin"]);

// Offers for the portal banner and the payment form: every shown coupon this company can still use.
export async function GET(req) {
  const supabase = getServiceSupabase();
  const caller = await getCallerProfile(req, supabase);
  if (caller?.error || !caller?.profile) {
    return NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 });
  }
  const role = String(caller.profile.role || "").trim().toLowerCase();
  const isGlobal = role === "super_admin" || ((role === "billing" || role === "billing_admin") && !caller.profile.tenant_id);
  const wanted = new URL(req.url).searchParams.get("tenant_id");
  const tenantId = isGlobal ? wanted || caller.profile.tenant_id : caller.profile.tenant_id;
  // tenantId goes into a filter string below, so it must look like an id.
  if (!REQUEST_ROLES.has(role) || !/^[0-9a-f-]{36}$/i.test(String(tenantId || ""))) return NextResponse.json({ offers: [] });

  const { data: list, error } = await supabase
    .from("coupons")
    .select("*")
    .eq("active", true)
    .eq("show_in_banner", true)
    .or(`tenant_id.is.null,tenant_id.eq.${tenantId}`)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });

  // A coupon this company has already used is never offered again, even a multi-use one.
  const { data: reds, error: redError } = await supabase
    .from("coupon_redemptions")
    .select("coupon_id")
    .eq("tenant_id", tenantId)
    .eq("status", "applied");
  if (redError) return NextResponse.json({ error: safeMsg(redError) }, { status: 400 });
  const used = new Set((reds || []).map((r) => r.coupon_id));

  const open = (list || []).filter((c) => !used.has(c.id) && !couponRuleError(c, tenantId));
  // Total uses, only for coupons that have a limit, in one paged query.
  const limited = open.filter((c) => c.max_uses != null).map((c) => c.id);
  const uses = new Map();
  if (limited.length) {
    const { data: rows, error: useError } = await fetchAllRows((from, to) =>
      supabase.from("coupon_redemptions").select("coupon_id").in("coupon_id", limited).eq("status", "applied")
        .order("id", { ascending: true }).range(from, to)
    );
    if (useError) return NextResponse.json({ error: safeMsg(useError) }, { status: 400 });
    for (const r of rows) uses.set(r.coupon_id, (uses.get(r.coupon_id) || 0) + 1);
  }
  const offers = open
    .filter((c) => c.max_uses == null || (uses.get(c.id) || 0) < Number(c.max_uses))
    .map((c) => ({ code: c.code, label: couponLabel(c), max_uses: c.tenant_id ? null : c.max_uses, valid_till: c.valid_till }));
  return NextResponse.json({ offers });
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
