// Single source of truth for the CallLead brand. Import from here instead of typing names or logo paths.
// (Safe for both server and browser code.)
//
// Rebrand plan: only the logo files + logo placement options use this file so far (Step 1).
// The text names below are ready for Step 2 onward, when "S2C / Simple2Call / SmartCall" wording is replaced.

export const BRAND = {
  product: "CallLead", // product name shown to customers
  company: "CallLead Solutions Private Limited", // legal company name (receipts, footer, emails)
  companyShort: "CallLead Solutions",
  domain: "calllead.in",
  url: "https://calllead.in",
  logos: {
    full: "/brand/calllead-logo.png", // colour, horizontal (website / app header)
    mono: "/brand/calllead-logo-mono.png", // black, with "Pvt. Ltd." (invoices, tax, legal)
    mark: "/brand/calllead-mark.png", // symbol only (tiny spaces)
    icon192: "/brand/calllead-icon-192.png", // app icon tile
    icon512: "/brand/calllead-icon-512.png",
  },
};

// Where the logo can be shown. The Super Admin switches each one on/off in
// Account Setup > Company Details (saved in company_settings.logo_places).
export const LOGO_PLACES = [
  { key: "website", label: "Website", hint: "Header and footer of the public pages" },
  { key: "app", label: "App / portal", hint: "Top of the CRM after sign-in (web and Android app)" },
  { key: "receipt", label: "Payment receipts", hint: "HTML and PDF receipts" },
];

export const DEFAULT_LOGO_PLACES = { website: true, app: true, receipt: true };

// Accepts anything (null, old rows, partial objects) and always returns all keys as booleans.
export function normalizeLogoPlaces(value) {
  const src = value && typeof value === "object" ? value : {};
  const out = {};
  for (const { key } of LOGO_PLACES) out[key] = typeof src[key] === "boolean" ? src[key] : DEFAULT_LOGO_PLACES[key];
  return out;
}
