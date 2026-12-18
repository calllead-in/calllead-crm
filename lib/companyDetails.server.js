// SERVER ONLY. "Seller" details printed on payment receipts. Set these in Vercel > Environment Variables:
// COMPANY_NAME, COMPANY_ADDRESS, COMPANY_GSTIN, COMPANY_PAN, COMPANY_EMAIL, COMPANY_PHONE, COMPANY_WEBSITE.
import { getPaymentDestinations } from "@/lib/paymentDestinations.server";

const env = (k, d = "") => String(process.env[k] ?? d).trim();

export function getCompanyDetails() {
  const dest = getPaymentDestinations();
  return {
    name: env("COMPANY_NAME", "Simple2call"),
    proprietor: env("COMPANY_PROPRIETOR", dest.neft.accountName),
    address: env("COMPANY_ADDRESS", dest.neft.branch ? `${dest.neft.branch}, India` : ""),
    gstin: env("COMPANY_GSTIN"),
    pan: env("COMPANY_PAN"),
    email: env("COMPANY_EMAIL"),
    phone: env("COMPANY_PHONE", dest.upi.upiNumber),
    website: env("COMPANY_WEBSITE"),
  };
}
