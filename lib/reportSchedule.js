// When an emailed report is due, and which days it covers. All dates are India time.
const IST = 5.5 * 3600 * 1000;
const DAY = 24 * 3600 * 1000;
export const FREQUENCIES = ["daily", "weekly", "monthly"];
export const ADMIN_ROLES = ["super_admin", "tenant_admin", "admin"];

// Latest send time at or before now: daily; weekly on Monday; monthly on the 1st.
export function latestDue(frequency, timeIst, now = Date.now()) {
  const [h, m] = String(timeIst).split(":").map(Number);
  const clock = (h * 60 + m) * 60000;
  const local = new Date(now + IST);
  let day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const matches = (d) =>
    frequency === "daily" || (frequency === "weekly" ? new Date(d).getUTCDay() === 1 : new Date(d).getUTCDate() === 1);
  while (!matches(day) || day + clock - IST > now) day -= DAY;
  return day + clock - IST;
}

export function isDue(s, now = Date.now()) {
  if (!s.active) return false;
  const due = latestDue(s.frequency, s.time_ist, now);
  return due > new Date(s.created_at).getTime() && (!s.last_sent_at || new Date(s.last_sent_at).getTime() < due);
}

// Whole days before the send day: yesterday, the last 7 days, or last month.
export function reportPeriod(frequency, at = Date.now()) {
  const local = new Date(at + IST);
  const today = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  let from = today - (frequency === "weekly" ? 7 : 1) * DAY;
  let end = today;
  if (frequency === "monthly") {
    end = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1);
    from = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 1, 1);
  }
  const ymd = (d) => new Date(d).toISOString().slice(0, 10);
  const first = ymd(from);
  const last = ymd(end - DAY);
  return { from: from - IST, to: end - IST - 1, label: first === last ? first : `${first} to ${last}` };
}
