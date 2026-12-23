// SERVER ONLY. "Seller" details printed on receipts, emails and the public pages.
// Order of use for every field:  1) value saved by the Super Admin (Account Setup > Company Details, table company_settings)
//                                2) Vercel env var  3) built-in default.
// Env vars: COMPANY_NAME, COMPANY_PROPRIETOR, COMPANY_ADDRESS, COMPANY_GSTIN, COMPANY_PAN, COMPANY_EMAIL, COMPANY_PHONE, COMPANY_WEBSITE.
import { getPaymentDestinations } from "@/lib/paymentDestinations.server";
import { BRAND, normalizeLogoPlaces } from "@/lib/brand";

const env = (k, d = "") => String(process.env[k] ?? d).trim();

export const COMPANY_FIELDS = ["name", "proprietor", "address", "gstin", "pan", "email", "phone", "website", "billing_email", "sales_email", "admin_alert_email"];

// Env / built-in values only (no database). Still used where no database client is at hand.
export function getCompanyDetails() {
  const dest = getPaymentDestinations();
  return {
    name: env("COMPANY_NAME", BRAND.company),
    proprietor: env("COMPANY_PROPRIETOR", dest.neft.accountName),
    address: env("COMPANY_ADDRESS", dest.neft.branch ? `${dest.neft.branch}, India` : ""),
    gstin: env("COMPANY_GSTIN"),
    pan: env("COMPANY_PAN"),
    email: env("COMPANY_EMAIL") || "support@calllead.in",
    billing_email: env("COMPANY_BILLING_EMAIL") || "billing@calllead.in",
    sales_email: env("COMPANY_SALES_EMAIL") || "sales@calllead.in",
    admin_alert_email: env("ADMIN_ALERT_EMAIL") || "admin@calllead.in",
    phone: env("COMPANY_PHONE", dest.upi.upiNumber),
    website: env("COMPANY_WEBSITE", BRAND.url),
  };
}

// Saved overrides (only the fields that have a value). Never throws: if the table is missing, env values are used.
export async function getCompanyOverrides(supabase) {
  try {
    const { data, error } = await supabase.from("company_settings").select("*").eq("id", true).maybeSingle();
    if (error || !data) return {};
    const out = {};
    for (const k of COMPANY_FIELDS) {
      const v = String(data[k] ?? "").trim();
      if (v) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

// Where the logo is shown (website / app / receipt). Never throws: if the column or table is missing, the logo shows everywhere.
export async function getLogoPlaces(supabase) {
  try {
    const { data, error } = await supabase.from("company_settings").select("logo_places").eq("id", true).maybeSingle();
    if (error || !data) return normalizeLogoPlaces(null);
    return normalizeLogoPlaces(data.logo_places);
  } catch {
    return normalizeLogoPlaces(null);
  }
}

// What receipts / emails / pages should print: saved value, else env, else default.
// Also carries `logoPlaces` so receipts know whether to print the logo.
export async function getCompanyDetailsAsync(supabase) {
  const base = getCompanyDetails();
  const over = supabase ? await getCompanyOverrides(supabase) : {};
  const logoPlaces = supabase ? await getLogoPlaces(supabase) : normalizeLogoPlaces(null);
  return { ...base, ...over, logoPlaces };
}
