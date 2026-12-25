/** @type {import('next').NextConfig} */

const isProd = process.env.NODE_ENV === "production";

// Optional: ANALYZE=true npm run build   (dev dependency; skipped if not installed)
let withBundleAnalyzer = (config) => config;
try {
  withBundleAnalyzer = require("@next/bundle-analyzer")({ enabled: process.env.ANALYZE === "true" });
} catch {
  /* not installed (e.g. production install without dev dependencies) */
}

// Content-Security-Policy.
// - Supabase (REST, storage, realtime) is the only third-party host the BROWSER talks to.
//   Brevo, FCM and Google OAuth are called from the server only, so they are not listed.
// - 'unsafe-inline' scripts are still needed because Next.js injects inline bootstrap scripts
//   and we do not use per-request nonces yet. Everything else is locked down.
// - 'unsafe-eval' and unpkg.com are allowed in development only (React refresh, react-scan).
function buildCsp({ frameAncestors }) {
  const supabase = "https://*.supabase.co";
  const supabaseWs = "wss://*.supabase.co";
  const directives = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", "https://challenges.cloudflare.com", ...(isProd ? [] : ["'unsafe-eval'", "https://unpkg.com"])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", supabase],
    "font-src": ["'self'", "data:"],
    "media-src": ["'self'", "blob:", "data:", supabase],
    "connect-src": ["'self'", supabase, supabaseWs, ...(isProd ? [] : ["ws:", "http://localhost:*"])],
    "frame-src": ["'self'", "blob:", supabase, "https://challenges.cloudflare.com"],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": frameAncestors,
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (isProd) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

// Headers every response gets.
const baseSecurityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // HTTPS only for 1 year. Browsers ignore this on plain http (localhost), so it is safe in dev.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig = {
  reactStrictMode: true,
  // Do not advertise the framework version.
  poweredByHeader: false,
  async redirects() {
    // Phones with an older app build and pages that still link the old APK name keep working.
    return [{ source: "/downloads/s2c-crm.apk", destination: "/downloads/calllead.apk", permanent: false }];
  },
  // The APK is stored in Supabase Storage but keeps its old address, so installed apps still update.
  // A rewrite (not a redirect) keeps the request on our domain, which the Android WebView expects.
  async rewrites() {
    const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/$/, "");
    if (!supabaseUrl) return [];
    return [{
      source: "/downloads/calllead.apk",
      destination: `${supabaseUrl}/storage/v1/object/public/releases/android/calllead.apk?download=calllead.apk`,
    }];
  },
  async headers() {
    return [
      {
        // Everything except the embeddable chat page: only our own site may frame it.
        source: "/((?!embed/).*)",
        headers: [
          ...baseSecurityHeaders,
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: buildCsp({ frameAncestors: ["'self'"] }) },
        ],
      },
      {
        // /embed/chat is meant to be placed in an <iframe> on customers' own websites,
        // so it may be framed by any site. It has no login and only talks to the public chat API.
        source: "/embed/:path*",
        headers: [
          ...baseSecurityHeaders,
          { key: "Content-Security-Policy", value: buildCsp({ frameAncestors: ["*"] }) },
        ],
      },
      // Sign-in pages stay out of search results (crawlable, so search engines can read this header).
      ...["/portal", "/reset-password"].map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      {
        // API answers can contain personal data: never let a browser or proxy cache them.
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "Pragma", value: "no-cache" },
        ],
      },
      {
        // Make browsers treat the file as an installable Android package.
        source: "/downloads/calllead.apk",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Content-Disposition", value: "attachment" },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        // Chat widget: tenants load this script from their own websites.
        // A public, read-only script: "*" is intended here (no cookies or credentials involved).
        source: "/calllead-chat.js",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "public, max-age=300, must-revalidate" },
        ],
      },
      {
        source: "/downloads/version.json",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
    ];
  },
};

module.exports = withBundleAnalyzer(nextConfig);
