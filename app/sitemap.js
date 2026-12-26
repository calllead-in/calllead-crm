import { SITE } from "@/lib/siteConfig";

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
  return pages.map(([path, priority, changeFrequency]) => ({
    url: `${SITE.url}${path}`,
    changeFrequency,
    priority,
  }));
}
