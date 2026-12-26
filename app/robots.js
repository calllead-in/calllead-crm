import { SITE } from "@/lib/siteConfig";

export default function robots() {
  return {
    // Search and AI crawlers are named so the permission is explicit; all get the same rules.
    rules: [{ userAgent: ["*", "Googlebot", "Bingbot", "GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "PerplexityBot"], allow: "/", disallow: ["/api/"] }],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
