import "./globals.css";
import "./theme.css";
import "./inline.css";
import "./tokens.css";
import { SITE } from "@/lib/siteConfig";
import { BRAND } from "@/lib/brand";
import CookieNotice from "@/app/components/CookieNotice";

// Facts Google reads to learn the site name and the company behind it. Social page links come from the
// Vercel variable NEXT_PUBLIC_SOCIAL_LINKS (comma separated, https only).
function structuredData() {
  const sameAs = String(process.env.NEXT_PUBLIC_SOCIAL_LINKS || "")
    .split(",").map((u) => u.trim()).filter((u) => /^https:\/\//.test(u));
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${SITE.url}/#organization`,
      name: SITE.name,
      legalName: BRAND.company,
      url: SITE.url,
      logo: `${SITE.url}${BRAND.logos.icon512}`,
      ...(sameAs.length ? { sameAs } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE.url}/#website`,
      name: SITE.name,
      alternateName: ["CallLead CRM", BRAND.domain],
      url: SITE.url,
      inLanguage: "en-IN",
      publisher: { "@id": `${SITE.url}/#organization` },
    },
  ];
}
// Search Console / Bing verification codes are read from Vercel variables, so no code change is needed later.
function verification() {
  const v = {};
  if (process.env.GOOGLE_SITE_VERIFICATION) v.google = process.env.GOOGLE_SITE_VERIFICATION.trim();
  if (process.env.BING_SITE_VERIFICATION) v.other = { "msvalidate.01": process.env.BING_SITE_VERIFICATION.trim() };
  return Object.keys(v).length ? v : undefined;
}

export const metadata = {
  metadataBase: new URL(SITE.url),
  icons: {
    icon: [{ url: "/icon.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icon.png", sizes: "192x192", type: "image/png" }],
  },
  title: {
    default: `${SITE.name} | Telecalling CRM with mobile calling and call log sync`,
    template: `%s | ${SITE.short}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: [
    "CallLead",
    "calllead.in",
    "telecalling CRM",
    "lead management software",
    "telecalling software India",
    "call log sync",
    "sales CRM India",
    "WhatsApp SMS email CRM",
    "telecaller app",
    "tele CRM",
    "lead generation CRM",
    "follow up reminder software",
  ],
  openGraph: {
    type: "website",
    siteName: SITE.name,
    title: `${SITE.name} - lead management with mobile calling`,
    description: SITE.description,
    url: "/",
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image", title: SITE.name, description: SITE.description },
  robots: { index: true, follow: true },
  verification: verification(),
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: SITE.short, statusBarStyle: "default" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#12284c",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {structuredData().map((d, i) => (
          <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(d).replace(/</g, "\\u003c") }} />
        ))}
        {children}
        <CookieNotice />
      </body>
    </html>
  );
}