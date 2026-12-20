// The public address of the app (for example https://calllead.in), taken from the
// NEXT_PUBLIC_APP_URL setting in Vercel. Used wherever the CRM shows a link to copy
// (API address, website chat code), so customers never see a preview or old address.
// Returns "" when the setting is missing; callers then fall back to the browser address.
export function configuredAppUrl() {
  return String(
    process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || ""
  )
    .trim()
    .replace(/\/$/, "");
}
