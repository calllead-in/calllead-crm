import { log } from "@/lib/log";
// Keeps database and server internals out of API responses.
//
//   return NextResponse.json({ error: safeMsg(error) }, { status: 500 });
//
// Messages written for people ("Phone number is required", "User already registered") pass through unchanged.
// Anything that looks like a database / driver / network error is logged on the server and replaced with a
// short generic message, so table names, column names, SQL and hints never reach the browser.
const GENERIC = "Something went wrong. Please try again.";

const DB_LOOKING =
  /relation "|column "|schema cache|could not find the|violates|syntax error|invalid input syntax|permission denied|row-level security|row level security|jwt|pgrst|postgres|sqlstate|fetch failed|aborted due to timeout|TimeoutError|AbortError|econn|etimedout|enotfound|socket hang up|supabase|function .* does not exist|operator does not exist|undefined|cannot read prop|is not a function|stack|at .*\(.*:\d+:\d+\)/i;

export function safeMsg(err, fallback = GENERIC) {
  const raw = typeof err === "string" ? err : String(err?.message || "");
  const code = String(err?.code || "");
  const looksInternal =
    !raw ||
    DB_LOOKING.test(raw) ||
    /^PGRST/i.test(code) ||
    /^[0-9A-Z]{5}$/.test(code) ||
    Boolean(err?.details) ||
    Boolean(err?.hint) ||
    raw.length > 300;

  if (!looksInternal) return raw;

  // Full detail stays on the server.
  log.error("api_error", { message: raw, code: code || undefined });
  if (/duplicate key|unique constraint|already exists/i.test(raw) || code === "23505") {
    return "This record already exists.";
  }
  if (/check constraint/i.test(raw) || code === "23514") {
    return "One of the selected values is not allowed here.";
  }
  if (/not-null constraint/i.test(raw) || code === "23502") {
    return "A required value is missing.";
  }
  if (/foreign key|violates/i.test(raw) || code === "23503") {
    return "This record is linked to other data and cannot be changed this way.";
  }
  if (/row-level security|permission denied/i.test(raw) || code === "42501") {
    return "You are not allowed to do this.";
  }
  return fallback;
}
