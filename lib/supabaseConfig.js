// Supabase settings come ONLY from environment variables (set them in Vercel > Settings > Environment
// Variables, and in .env.local for local work). Nothing project-specific is hard-coded in the source.
//   NEXT_PUBLIC_SUPABASE_URL                 https://<project>.supabase.co
//   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY     publishable (anon) key - safe for the browser
//   SUPABASE_SECRET_KEY                      secret / service-role key - SERVER ONLY, never NEXT_PUBLIC_
// NEXT_PUBLIC_* values are inlined at build time, so redeploy after changing them.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  "";

export const supabaseConfig = {
  url,
  publishableKey,
  jwksUrl:
    process.env.NEXT_PUBLIC_SUPABASE_JWKS_URL ||
    process.env.SUPABASE_JWKS_URL ||
    (url ? `${url.replace(/\/$/, "")}/auth/v1/.well-known/jwks.json` : ""),
  secretKey: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "",
};
