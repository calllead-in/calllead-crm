// One JSON object per line, with tokens, emails and phone numbers removed. Safe in Node and Edge.
const SECRET_KEY = /token|secret|password|passwd|authorization|cookie|api[-_]?key|signature/i;
const PII_KEY = /phone|mobile|msisdn|customer_number|e-?mail/i;
const UUID = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

const scrubPart = (s) =>
  s
    .replace(/\bBearer\s+[\w.~+/=-]+/gi, "Bearer [redacted]")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/\b(?:s2cd|sb_secret|sb_publishable|xkeysib)[_-][\w-]{8,}/g, "[token]")
    .replace(/\b[0-9a-f]{40,}\b/gi, "[token]")
    .replace(/((?:token|secret|key|password)=)[^&\s"']+/gi, "$1[redacted]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]")
    .replace(/(?<![\w])\+?\d(?:[\s().-]{0,2}\d){9,14}(?![\w])/g, "[phone]");

/** Scrubs free text. UUIDs are kept, because they are what makes a log line traceable. */
export const scrub = (text) =>
  String(text)
    .split(UUID)
    .map((part, i) => (i % 2 ? part : scrubPart(part)))
    .join("");

function clean(value, key = "", depth = 0) {
  if (value === null || value === undefined) return value;
  if (SECRET_KEY.test(key) || PII_KEY.test(key)) return "[redacted]";
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return { name: value.name, message: scrub(value.message).slice(0, 500), ...(value.code ? { code: scrub(value.code) } : {}) };
  }
  if (typeof value !== "object") return scrub(value).slice(0, 500);
  if (depth >= 3) return "[object]";
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => clean(v, key, depth + 1));
  return Object.fromEntries(Object.entries(value).slice(0, 30).map(([k, v]) => [k, clean(v, k, depth + 1)]));
}

export function format(level, event, fields = {}) {
  return JSON.stringify({ ...clean(fields), ts: new Date().toISOString(), level, event });
}

const write = (level, sink) => (event, fields) => {
  try {
    sink(format(level, event, fields));
  } catch {
    /* logging must never fail the request */
  }
};

export const log = {
  info: write("info", (l) => console.log(l)),
  warn: write("warn", (l) => console.warn(l)),
  error: write("error", (l) => console.error(l)),
};
