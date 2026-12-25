// Coupons: shared by the API routes (server) and the payment form (preview). No server-only imports here.

export const COUPON_TYPES = ["percent"];

export function normalizeCouponCode(v) {
  return String(v || "").trim().toUpperCase().replace(/\s+/g, "").slice(0, 32);
}

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export function couponLabel(c) {
  const cap = Number(c?.max_discount_rupees || 0);
  return `${Number(c?.value || 0)}% off${cap > 0 ? ` (up to ${inr(cap)})` : ""}`;
}

// quote: { seats, duration_days, subtotal_paise }  ->  what the coupon changes.
export function applyCouponToQuote(coupon, quote) {
  const pct = Math.min(100, Math.max(0, Number(coupon?.value || 0)));
  const subtotal = Number(quote?.subtotal_paise || 0);
  const cap = Number(coupon?.max_discount_rupees || 0);
  let discount = Math.round((subtotal * pct) / 100);
  const uncapped = discount;
  if (cap > 0) discount = Math.min(discount, cap * 100);
  discount = Math.min(Math.max(0, discount), subtotal);
  return {
    discount_paise: discount,
    capped: discount < uncapped,
    extra_days: 0,
    extra_users: 0,
    total_payable_paise: subtotal - discount,
    seats_total: Number(quote?.seats || 0),
    duration_days_total: Number(quote?.duration_days || 0),
  };
}

const INVALID = "This coupon code is not valid.";

async function countApplied(supabase, couponId, tenantId = null) {
  let q = supabase
    .from("coupon_redemptions")
    .select("id", { count: "exact", head: true })
    .eq("coupon_id", couponId)
    .eq("status", "applied");
  if (tenantId) q = q.eq("tenant_id", tenantId);
  const { count, error } = await q;
  if (error) throw new Error(error.message);
  return count || 0;
}

// Rules that need no database lookup. Returns an error message, or "".
export function couponRuleError(coupon, tenantId, now = Date.now()) {
  if (!coupon || !coupon.active) return INVALID;
  if (coupon.valid_from && new Date(coupon.valid_from).getTime() > now) return INVALID;
  if (coupon.valid_till && new Date(coupon.valid_till).getTime() < now) return "This coupon has expired.";
  if (coupon.tenant_id && String(coupon.tenant_id) !== String(tenantId)) return INVALID;
  return "";
}

// Returns { coupon, effect } or { error }.
export async function checkCoupon(supabase, { code, tenantId, quote }) {
  const clean = normalizeCouponCode(code);
  if (!clean) return { error: "Please enter a coupon code." };
  try {
    const { data: coupon, error } = await supabase
      .from("coupons")
      .select("*")
      .ilike("code", clean)
      .maybeSingle();
    if (error) {
      return { error: /does not exist|schema cache/i.test(error.message || "") ? "Coupons are not available yet." : error.message };
    }
    const ruleError = couponRuleError(coupon, tenantId);
    if (ruleError) return { error: ruleError };
    if (coupon.max_uses != null && (await countApplied(supabase, coupon.id)) >= Number(coupon.max_uses)) {
      return { error: "This coupon has reached its usage limit." };
    }
    if (coupon.one_per_tenant && (await countApplied(supabase, coupon.id, tenantId)) > 0) {
      return { error: "You have already used this coupon." };
    }
    return { coupon, effect: applyCouponToQuote(coupon, quote) };
  } catch (e) {
    return { error: e?.message || "Could not check the coupon." };
  }
}
