// Customer-data download guard. page.js sets it from the signed-in profile;
// Provisioning / NOC / Billing etc. are blocked unless "download_data" is on.
let allowed = true;
export function setDownloadAllowed(v) {
  allowed = Boolean(v);
}
export function isDownloadAllowed() {
  return allowed;
}
export function guardDownload() {
  if (allowed) return true;
  if (typeof window !== "undefined") {
    window.alert("Downloading customer data is not enabled for your role.");
  }
  return false;
}
