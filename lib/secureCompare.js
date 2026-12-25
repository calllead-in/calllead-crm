import crypto from "crypto";

/** Constant-time string comparison. Empty values never match. */
export function secureEqual(a, b) {
  if (!a || !b) return false;
  const hash = (v) => crypto.createHash("sha256").update(String(v)).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
}
