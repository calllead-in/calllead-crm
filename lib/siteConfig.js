// Central place for marketing-site settings. Edit here (or set env vars in Vercel).
// When you buy your domain, set NEXT_PUBLIC_APP_URL=https://yourdomain.com in Vercel
// (NEXT_PUBLIC_SITE_URL is still accepted). This is the single web-side place for the app address;
// the Android build reads the matching value from CRM_BASE_URL / -PapiBaseUrl.

import fs from "fs";
import path from "path";

const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const SITE = {
  name: "S2C Telecalling CRM",
  short: "S2C CRM",
  tagline: "Telecalling CRM with mobile calling, call log sync and laptop-to-mobile actions",
  description:
    "S2C Telecalling CRM helps sales and telecalling teams manage leads, make calls from their phone, log dispositions and send SMS, WhatsApp and email - with an Android app that syncs call logs and hands calls, SMS, WhatsApp and email from your laptop to your phone.",
  url: (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    (vercelHost ? `https://${vercelHost}` : "http://localhost:3000")
  ).replace(/\/$/, ""),
  // TODO: replace with your real contact details (or set the env vars).
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@example.com",
  phone: process.env.NEXT_PUBLIC_CONTACT_PHONE || "",
  whatsapp: process.env.NEXT_PUBLIC_CONTACT_WHATSAPP || "", // digits only, e.g. 919876543210
  company: process.env.NEXT_PUBLIC_COMPANY_NAME || "S2C",
  // Public key of your own company's website chat (Account Setup -> Chat -> "Add the chat to your website").
  // Set NEXT_PUBLIC_SITE_CHAT_KEY in Vercel to show the chat bot on this website. Leave empty for no bot.
  chatKey: (process.env.NEXT_PUBLIC_SITE_CHAT_KEY || "").trim(),
};

// Latest published Android build (written by the APK workflow into public/downloads/version.json).
function readApkVersion() {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "downloads", "version.json"), "utf8"));
    return v?.versionName || "";
  } catch {
    return "";
  }
}

export const APP = {
  android: {
    // Put the built APK at public/downloads/s2c-crm.apk, then set
    // NEXT_PUBLIC_ANDROID_APK_READY=true in Vercel to turn the button on.
    apk: "/downloads/s2c-crm.apk",
    // Button turns on automatically when public/downloads/s2c-crm.apk exists in the repo.
    ready:
      process.env.NEXT_PUBLIC_ANDROID_APK_READY === "true" ||
      fs.existsSync(path.join(process.cwd(), "public", "downloads", "s2c-crm.apk")),
    version: process.env.NEXT_PUBLIC_ANDROID_VERSION || readApkVersion() || "1.0.0",
    minOs: "Android 8.0 (API 26) or newer",
    playStoreUrl: process.env.NEXT_PUBLIC_PLAY_STORE_URL || "",
  },
  ios: {
    appStoreUrl: process.env.NEXT_PUBLIC_APP_STORE_URL || "",
  },
};

export const NAV = [
  { href: "/features", label: "Features" },
  { href: "/download", label: "Download App" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact" },
];
