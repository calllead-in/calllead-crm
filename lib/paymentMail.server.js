// SERVER ONLY. A submitted payment is mailed to billing, an approved one to admin.
import { getCompanyDetailsAsync } from "@/lib/companyDetails.server";
import { sendBrevoTransactionalEmail, escapeHtml } from "@/lib/signupHelpers";
import { fullAddress } from "@/lib/billingRecords";

const day = (v) => (v ? new Date(v).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" }) : "");
const rupees = (paise) => `Rs. ${(Number(paise || 0) / 100).toLocaleString("en-IN")}`;

// Never throws: a failed email must not stop the payment.
export async function sendPaymentMail(supabase, tx, approved) {
  try {
    const company = await getCompanyDetailsAsync(supabase);
    const { data } = await supabase.from("profiles").select("full_name, email, phone_number")
      .eq("tenant_id", tx.tenant_id).eq("role", "tenant_admin").order("created_at").limit(1);
    const admin = data?.[0] || {};
    const b = tx.billing || {};
    const meta = tx.metadata || {};
    const coupon = meta.coupon;
    const start = approved ? meta.license_starts_at : meta.requested_start_date;
    const end = approved && start ? new Date(new Date(start).getTime() + Number(tx.duration_days || 0) * 86400000) : null;
    const extraUsers = coupon ? Number(tx.seats_added || 0) - Number(coupon.paid_users || 0) : 0;
    const extraDays = coupon ? Number(tx.duration_days || 0) - Number(coupon.paid_days || 0) : 0;
    const title = approved ? "Payment confirmed" : "Payment awaiting verification";
    const rows = [
      ["Company", tx.tenant_name],
      ["Admin name", admin.full_name],
      ["Email", admin.email],
      ["Mobile", admin.phone_number || b.billing_phone],
      ["Legal name", b.legal_name],
      ["Billing contact", b.billing_contact_name],
      ["Billing email", b.billing_email],
      ["Billing mobile", b.billing_phone],
      ["Billing address", fullAddress(b)],
      ["GSTIN", tx.gstin || b.gstin],
      ["PAN", tx.pan_number || b.pan_number],
      ["Amount", rupees(tx.amount)],
      ["Users", tx.seats_added],
      ["Duration", `${tx.duration_days} days`],
      [approved ? "Licence start" : "Requested start", day(start)],
      ["Licence end", day(end)],
      ["Payment mode", String(tx.gateway || "").replace(/_/g, " ")],
      ["UTR", meta.reference_note || tx.gateway_payment_id],
      ["Receipt ID", tx.receipt_number],
      ["Coupon code", coupon?.code],
      ["Discount", coupon ? rupees(coupon.discount_paise) : ""],
      ["Extra users", extraUsers > 0 ? extraUsers : ""],
      ["Extra days", extraDays > 0 ? extraDays : ""],
    ].filter(([, v]) => v);
    const textContent = [title, "", ...rows.map(([k, v]) => `${k}: ${v}`)].join("\n");
    const htmlContent = `<h3>${title}</h3><table cellpadding="4">${rows.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td><b>${escapeHtml(v)}</b></td></tr>`).join("")}</table>`;
    const toEmail = approved ? company.admin_alert_email : company.billing_email;
    if (toEmail) {
      await sendBrevoTransactionalEmail({ toEmail, subject: `${title} - ${tx.tenant_name} - ${tx.receipt_number}`, textContent, htmlContent });
    }
  } catch (err) {
    console.error("[payment mail]", err?.message || err);
  }
}
