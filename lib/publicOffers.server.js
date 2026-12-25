// SERVER ONLY. Offers shown to website visitors: active, marked "show", open to ANY company (never a
// company-specific code), inside their dates and not used up. Only safe fields are returned.
import { getServiceSupabase } from "@/lib/supabaseServer";
import { couponLabel, couponRuleError } from "@/lib/coupons";

export async function getPublicOffers() {
  try {
    const sb = getServiceSupabase();
    const { data, error } = await sb.from("coupons").select("*")
      .eq("active", true).eq("show_in_banner", true).is("tenant_id", null)
      .order("created_at", { ascending: false }).limit(10);
    if (error) return [];
    const offers = [];
    for (const c of data || []) {
      if (couponRuleError(c, null)) continue;
      if (c.max_uses != null) {
        const { count, error: e } = await sb.from("coupon_redemptions")
          .select("id", { count: "exact", head: true }).eq("coupon_id", c.id).eq("status", "applied");
        if (e || (count || 0) >= Number(c.max_uses)) continue;
      }
      offers.push({
        code: c.code, label: couponLabel(c), value: c.value, max_discount_rupees: c.max_discount_rupees,
        max_uses: c.max_uses, valid_till: c.valid_till,
      });
    }
    return offers;
  } catch {
    return [];
  }
}
