import { BRAND } from "@/lib/brand";

// PWA manifest: lets iPhone/Android users "Add to Home Screen" and open the CRM full-screen.
export default function manifest() {
  return {
    name: `${BRAND.product} by ${BRAND.companyShort}`,
    short_name: BRAND.product,
    description: "Lead management and calling for telecalling teams",
    start_url: "/portal",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#12284c",
    icons: [
        { "src": "/icon.png", "sizes": "192x192", "type": "image/png"}
      { src: BRAND.logos.icon192, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: BRAND.logos.icon512, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/calllead-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

