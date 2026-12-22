import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/supabaseConfig";

// URL and publishable key come from NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
// (set in Vercel and .env.local). They are inlined at build time: redeploy after changing them.
if (!supabaseConfig.url || !supabaseConfig.publishableKey) {
  throw new Error(
    "Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, then rebuild."
  );
}

export const supabase = createClient(supabaseConfig.url, supabaseConfig.publishableKey);
