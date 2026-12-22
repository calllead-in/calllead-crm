import "./globals.css";
import { SITE } from "@/lib/siteConfig";

export const metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} | Lead management, calling and call recording app`,
    template: `%s | ${SITE.short}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: [
    "CallLead",
    "calllead.in",
    "telecalling CRM",
    "lead management software",
    "call recording app",
    "call log sync",
    "sales CRM India",
    "WhatsApp SMS email CRM",
    "telecaller app",
  ],
  alternates: { canonical: "/" },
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
        {process.env.NODE_ENV === "development" && (
          <script src="https://unpkg.com/react-scan/dist/auto.global.js" crossOrigin="anonymous" />
        )}{children}</body>
    </html>
  );
}
