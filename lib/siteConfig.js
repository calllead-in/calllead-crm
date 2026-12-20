// Central place for marketing-site settings. Brand names come from lib/brand.js.
// When you buy your domain, set NEXT_PUBLIC_APP_URL=https://yourdomain.com in Vercel
// (NEXT_PUBLIC_SITE_URL is still accepted). This is the single web-side place for the app address;
// the Android build reads the matching value from CRM_BASE_URL / -PapiBaseUrl.

import fs from "fs";
import path from "path";
import { BRAND } from "@/lib/brand";

const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const SITE = {
  name: BRAND.product,
  short: BRAND.product,
  tagline: "Telecalling CRM with mobile calling, call log sync and laptop-to-mobile actions",
  description:
    `${BRAND.product} helps sales and telecalling teams manage leads, make calls from their phone, log dispositions and send SMS, WhatsApp and email - with an Android app that syncs call logs and hands calls, SMS, WhatsApp and email from your laptop to your phone.`,
  url: (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    (vercelHost ? `https://${vercelHost}` : "http://localhost:3000")
  ).replace(/\/$/, ""),
  // Company name, email, phone and address are NOT set here: the website reads them from the
  // company details saved by the Super Admin (see lib/companyPublic.server.js).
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
    // Put the built APK at public/downloads/calllead.apk, then set
    // NEXT_PUBLIC_ANDROID_APK_READY=true in Vercel to turn the button on.
    apk: "/downloads/calllead.apk",
    // Button turns on automatically when public/downloads/calllead.apk exists in the repo.
    ready:
      process.env.NEXT_PUBLIC_ANDROID_APK_READY === "true" ||
      fs.existsSync(path.join(process.cwd(), "public", "downloads", "calllead.apk")),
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
  { href: "/use-cases", label: "Use cases" },
  { href: "/pricing", label: "Pricing" },
  { href: "/download", label: "Download App" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];
