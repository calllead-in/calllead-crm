/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async redirects() {
    // Phones with an older app build and pages that still link the old APK name keep working.
    return [{ source: "/downloads/s2c-crm.apk", destination: "/downloads/calllead.apk", permanent: false }];
  },
  async headers() {
    return [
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
        source: "/calllead-chat.js",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "public, max-age=300, must-revalidate" },
        ],
      },
      {
        // Old address of the chat widget: a small loader that pulls in calllead-chat.js.
        source: "/s2c-chat.js",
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

module.exports = nextConfig;
