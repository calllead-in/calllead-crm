"use client";
// BreadcrumbList structured data for every website page except Home (rendered on the server too).
import { usePathname } from "next/navigation";
// lib/siteConfig.js reads files, so it cannot be imported in the browser.
import { GUIDES } from "@/lib/guides";

const BASE = (process.env.NEXT_PUBLIC_APP_URL || "https://www.calllead.in").replace(/\/$/, "");
const NAMES = { features: "Features", "use-cases": "Use cases", pricing: "Pricing", download: "Download app", compare: "Compare", faq: "FAQ", contact: "Contact", guides: "Guides", signup: "Sign up", privacy: "Privacy policy", terms: "Terms of use", cookies: "Cookie policy", refunds: "Refund policy" };

export default function Breadcrumbs() {
  const parts = (usePathname() || "").split("/").filter(Boolean);
  if (!parts.length) return null;
  const items = [{ name: "Home", path: "" }];
  parts.forEach((p, i) => {
    const name = NAMES[p] || GUIDES.find((g) => g.slug === p)?.title;
    if (name) items.push({ name, path: `/${parts.slice(0, i + 1).join("/")}` });
  });
  const data = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${BASE}${c.path}` })),
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
