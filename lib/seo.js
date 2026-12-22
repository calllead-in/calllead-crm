// Per-page SEO: canonical address plus matching Open Graph / Twitter preview.
// Next.js replaces (does not merge) openGraph per page, so the image is listed here too.
import { SITE } from "@/lib/siteConfig";

const image = { url: "/opengraph-image.png", width: 1200, height: 630, alt: `${SITE.name} - telecalling CRM` };

export function pageMetadata({ title, description, path }) {
  const full = `${title} | ${SITE.short}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE.name, locale: "en_IN", url: path, title: full, description, images: [image] },
    twitter: { card: "summary_large_image", title: full, description, images: [image.url] },
  };
}
