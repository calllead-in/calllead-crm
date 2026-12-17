/**
 * Normalizes Indian phone numbers stored as 10 digits in DB.
 * Examples:
 *  - "8976428942"      -> { e164: "+918976428942", waDigits: "918976428942", national10: "8976428942" }
 *  - "08976428942"     -> { e164: "+918976428942", waDigits: "918976428942", national10: "8976428942" }
 *  - "918976428942"    -> { e164: "+918976428942", waDigits: "918976428942", national10: "8976428942" }
 *  - "+918976428942"   -> { e164: "+918976428942", waDigits: "918976428942", national10: "8976428942" }
 */
export function normalizeIndianPhone(rawPhone) {
  if (!rawPhone) return { e164: "", waDigits: "", national10: "" };
  const digitsOnly = String(rawPhone).replace(/\D/g, "");

  let national10 = digitsOnly;
  if (digitsOnly.length === 12 && digitsOnly.startsWith("91")) {
    national10 = digitsOnly.slice(2);
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith("0")) {
    national10 = digitsOnly.slice(1);
  } else if (digitsOnly.length > 10) {
    national10 = digitsOnly.slice(-10);
  }

  if (national10.length !== 10) {
    const fallbackDigits = digitsOnly;
    return {
      e164: fallbackDigits ? `+${fallbackDigits}` : "",
      waDigits: fallbackDigits,
      national10: fallbackDigits,
    };
  }

  return {
    e164: `+91${national10}`,
    waDigits: `91${national10}`,
    national10,
  };
}

export function buildWhatsAppUrl(rawPhone, messageText = "") {
  const { waDigits } = normalizeIndianPhone(rawPhone);
  if (!waDigits) return null;
  const encodedText = messageText ? `?text=${encodeURIComponent(messageText)}` : "";
  return `https://wa.me/${waDigits}${encodedText}`;
}
