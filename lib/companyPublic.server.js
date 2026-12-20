// SERVER ONLY. Public-safe company details for the marketing pages (name, email, phone, address, website;
// never PAN / GSTIN). Same source as receipts and invoices: 1) what the Super Admin saved in Account Setup >
// Company Details (table company_settings), 2) the COMPANY_* Vercel variables. Cached for 5 minutes and refreshed
// at once when the Super Admin saves new details. An empty result is never kept in the cache.
import { unstable_cache } from "next/cache";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getCompanyOverrides, getLogoPlaces } from "@/lib/companyDetails.server";
import { normalizeLogoPlaces } from "@/lib/brand";

export const COMPANY_CACHE_TAG = "company-details";

const FIELDS = ["name", "email", "phone", "address", "website"];
const fromEnv = (f) => String(process.env[`COMPANY_${f.toUpperCase()}`] || "").trim();

async function loadFresh() {
  const out = { name: "", email: "", phone: "", address: "", website: "", logoPlaces: normalizeLogoPlaces(null) };
  try {
    const sb = getServiceSupabase();
    const saved = await getCompanyOverrides(sb);
    for (const f of FIELDS) out[f] = String(saved?.[f] || "").trim() || fromEnv(f);
    out.logoPlaces = await getLogoPlaces(sb);
  } catch {
    for (const f of FIELDS) out[f] = fromEnv(f);
  }
  return out;
}

const cached = unstable_cache(loadFresh, ["public-company-details-v3"], { revalidate: 300, tags: [COMPANY_CACHE_TAG] });

export async function getPublicCompany() {
  let c = await cached();
  if (!FIELDS.some((f) => c?.[f])) c = await loadFresh(); // never serve an old empty answer
  return c;
}
