import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { computeLicenseQuote } from "@/lib/pricing";
import { getPaymentDestinations, buildUpiLink } from "@/lib/paymentDestinations.server";
import { checkCoupon } from "@/lib/coupons";

export const dynamic = "force-dynamic";

// Same roles that may submit a licence payment request (app/api/transactions).
const ALLOWED = new Set(["super_admin", "tenant_admin", "admin", "billing", "billing_admin"]);

// Payment details are only given to a signed-in admin. The amount in the UPI link / QR is worked out HERE from
// the shared price list, so it cannot be changed from the browser.  Query: users, months.
export async function GET(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return NextResponse.json({ error: "Supabase server client not configured." }, { status: 500 });
    const caller = await getCallerProfile(req, supabase);
    if (caller?.error || !caller?.profile) {
      return NextResponse.json({ error: caller?.error || "Unauthorized" }, { status: caller?.status || 401 });
    }
    if (!ALLOWED.has(String(caller.profile.role || "").trim().toLowerCase())) {
      return NextResponse.json({ error: "Not authorized to see payment details." }, { status: 403 });
    }

    const sp = new URL(req.url).searchParams;
    const users = Math.min(5000, Math.max(1, Math.floor(Number(sp.get("users")) || 1)));
    const months = Math.min(60, Math.max(1, Math.floor(Number(sp.get("months")) || 1)));
    const quote = computeLicenseQuote(users, months);

    // Optional coupon: the QR / UPI link then carries only the amount left to pay.
    let payAmount = quote.totalAmount;
    const couponCode = String(sp.get("coupon") || "").trim();
    if (couponCode && caller.profile.tenant_id) {
      const cc = await checkCoupon(supabase, {
        code: couponCode,
        tenantId: caller.profile.tenant_id,
        quote: { seats: quote.users, duration_days: quote.durationDays, subtotal_paise: Math.round(quote.totalAmount * 100) },
      });
      if (!cc.error) payAmount = cc.effect.total_payable_paise / 100;
    }

    const dest = getPaymentDestinations();
    const upiLink = buildUpiLink({
      upiId: dest.upi.upiId,
      payeeName: dest.upi.payeeName,
      amount: payAmount,
      note: `CallLead ${quote.users} users ${quote.months}m`,
    });
    let qrSvg = "";
    try {
      qrSvg = await QRCode.toString(upiLink, { type: "svg", margin: 1, width: 220, errorCorrectionLevel: "M" });
    } catch {
      qrSvg = "";
    }

    return NextResponse.json({
      ok: true,
      quote,
      pay_amount: payAmount,
      neft: dest.neft,
      upi: { ...dest.upi, link: upiLink, qr_svg: qrSvg },
      payment_link: dest.paymentLink || "",
    });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Failed to load payment details.") }, { status: 500 });
  }
}
