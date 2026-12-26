import { SITE } from "@/lib/siteConfig";
import { GUIDES, GUIDES_UPDATED } from "@/lib/guides";

export default function sitemap() {
  const pages = [
    ["", 1.0, "weekly"],
    ["/features", 0.9, "monthly"],
    ["/use-cases", 0.8, "monthly"],
    ["/download", 0.9, "monthly"],
    ["/pricing", 0.7, "monthly"],
    ["/faq", 0.7, "monthly"],
    ["/compare", 0.7, "monthly"],
    ["/contact", 0.6, "yearly"],
    ["/signup", 0.8, "yearly"],
    ["/privacy", 0.3, "yearly"],
    ["/refunds", 0.3, "yearly"],
    ["/cookies", 0.3, "yearly"],
    ["/terms", 0.3, "yearly"],
  ];
  pages.push(["/guides", 0.7, "monthly"], ...GUIDES.map((g) => [`/guides/${g.slug}`, 0.6, "monthly"]));
  // Update GUIDES_UPDATED, or this date, when page content changes.
  return pages.map(([path, priority, changeFrequency]) => ({
    lastModified: GUIDES_UPDATED,
    url: `${SITE.url}${path}`,
    changeFrequency,
    priority,
  }));
}
