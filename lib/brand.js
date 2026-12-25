// Single source of truth for the CallLead brand. Import from here instead of typing names or logo paths.
// (Safe for both server and browser code.)
//
// Rebrand plan: see docs/DOCUMENTATION.md. Old internal values such as telephony type "simple2call" and call provider
// "smartcall" stay in the database; only the words people SEE are changed (use the helpers below).

export const BRAND = {
  product: "CallLead", // product name shown to customers
  company: "CallLead Technologies Private Limited", // legal company name (receipts, footer, emails)
  companyShort: "CallLead Technologies",
  domain: "calllead.in",
  url: "https://calllead.in",
  logos: {
    full: "/brand/calllead-logo.png", // colour, horizontal (website / app header)
    web: "/brand/calllead-logo.webp", // same artwork, smaller, for on-screen <img> only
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

// Label for a call provider / source value saved in the database. Old values "smartcall" / "simple2call" (or empty)
// are shown as the product name; anything else (e.g. "mobile", "Facebook") is shown as it is.
export function providerLabel(value) {
  const v = String(value || "").trim();
  if (!v || /^(smartcall|simple2call)$/i.test(v)) return BRAND.product;
  return v;
}

// Name of the telephony option whose stored value is "simple2call".
export const TELEPHONY_LABEL = "CallLead calling";
