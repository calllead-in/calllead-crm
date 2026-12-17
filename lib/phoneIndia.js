// Indian phone normalisation. The database keeps numbers as stored (usually 10 digits); this only builds
// the forms WhatsApp / tel: / sms: need. Numbers that already carry another country code are left alone.
//   "8976428942" | "08976428942" | "918976428942" | "+91 89764 28942"
//     -> { national10: "8976428942", e164: "+918976428942", waDigits: "918976428942" }
export function normalizeIndianPhone(rawPhone) {
  const digits = String(rawPhone ?? "").replace(/\D/g, "");
  if (!digits) return { e164: "", waDigits: "", national10: "" };
  let national10 = "";
  if (digits.length === 10) national10 = digits;
  else if (digits.length === 11 && digits.startsWith("0")) national10 = digits.slice(1);
  else if (digits.length === 12 && digits.startsWith("91")) national10 = digits.slice(2);
  else if (digits.length === 13 && digits.startsWith("091")) national10 = digits.slice(3);
  if (national10) return { e164: `+91${national10}`, waDigits: `91${national10}`, national10 };
  return { e164: `+${digits}`, waDigits: digits, national10: "" }; // foreign / short number: unchanged
}

export const toWhatsAppDigits = (rawPhone) => normalizeIndianPhone(rawPhone).waDigits;
export const toE164 = (rawPhone) => normalizeIndianPhone(rawPhone).e164;

export function buildWhatsAppUrl(rawPhone, messageText = "") {
  const wa = toWhatsAppDigits(rawPhone);
  const text = messageText ? `?text=${encodeURIComponent(messageText)}` : "";
  return wa ? `https://wa.me/${wa}${text}` : text ? `https://wa.me/${text}` : "https://wa.me/";
}
