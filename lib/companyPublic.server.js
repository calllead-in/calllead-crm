// SERVER ONLY. Public-safe company details for the marketing pages (name, email, phone, address, website;
// never PAN / GSTIN). Cached for 5 minutes and refreshed at once when the Super Admin saves new details.
import { unstable_cache } from "next/cache";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getCompanyOverrides } from "@/lib/companyDetails.server";

export const COMPANY_CACHE_TAG = "company-details";

// Returns ONLY values the Super Admin saved; pages fall back to their own SITE values when a field is empty.
export const getPublicCompany = unstable_cache(
  async () => {
    try {
      const o = await getCompanyOverrides(getServiceSupabase());
      return { name: o.name || "", email: o.email || "", phone: o.phone || "", address: o.address || "", website: o.website || "" };
    } catch {
      return { name: "", email: "", phone: "", address: "", website: "" };
    }
  },
  ["public-company-details"],
  { revalidate: 300, tags: [COMPANY_CACHE_TAG] }
);
