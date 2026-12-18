// SERVER ONLY. "Seller" details printed on receipts, emails and the public pages.
// Order of use for every field:  1) value saved by the Super Admin (Account Setup > Company Details, table company_settings)
//                                2) Vercel env var  3) built-in default.
// Env vars: COMPANY_NAME, COMPANY_PROPRIETOR, COMPANY_ADDRESS, COMPANY_GSTIN, COMPANY_PAN, COMPANY_EMAIL, COMPANY_PHONE, COMPANY_WEBSITE.
import { getPaymentDestinations } from "@/lib/paymentDestinations.server";

const env = (k, d = "") => String(process.env[k] ?? d).trim();

export const COMPANY_FIELDS = ["name", "proprietor", "address", "gstin", "pan", "email", "phone", "website"];

// Env / built-in values only (no database). Still used where no database client is at hand.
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

// What receipts / emails / pages should print: saved value, else env, else default.
export async function getCompanyDetailsAsync(supabase) {
  const base = getCompanyDetails();
  const over = supabase ? await getCompanyOverrides(supabase) : {};
  return { ...base, ...over };
}
