// PWA manifest: lets iPhone/Android users "Add to Home Screen" and open the CRM full-screen.
export default function manifest() {
  return {
    name: "S2C Telecalling CRM",
    short_name: "S2C CRM",
    description: "Lead management and calling for telecalling teams",
    start_url: "/portal",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#4f46e5",
    icons: [
      { src: "/icon-192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
