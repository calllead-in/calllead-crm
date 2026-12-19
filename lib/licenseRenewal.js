// Renewal helper shared by the tenant-admin expiry alert and the payment form (client-safe, no server imports).
// Works on license_periods rows: { seat_count, starts_at, ends_at }.

const DAY = 24 * 60 * 60 * 1000;
const IST_OFFSET = 5.5 * 60 * 60 * 1000;
export const ALERT_WINDOW_DAYS = 5;

const ms = (v, fallback) => {
  if (!v) return fallback;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? fallback : t;
};

export function istYmd(value) {
  const t = typeof value === "number" ? value : new Date(value).getTime();
  return new Date(t + IST_OFFSET).toISOString().slice(0, 10);
}

export function addDaysYmd(ymd, days) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function seatsAt(periods, t) {
  let sum = 0;
  for (const p of periods) {
    const st = ms(p.starts_at, 0);
    const en = ms(p.ends_at, Infinity);
    if (st <= t && en > t) sum += Math.max(0, Number(p.seat_count || 0));
  }
  return sum;
}

/**
 * Looks at the running licenses that end within the next 5 days.
 * Returns null when nothing needs attention, otherwise:
 *  { endsAt, daysLeft, seatsBefore, seatsAfter, shortfall, months, startDate, label }
 *  - seatsBefore: seats in force just before the first expiry
 *  - seatsAfter:  seats in force the next day (renewals / upcoming licenses included)
 * Same or more seats after expiry => null (no notification).
 */
export function analyzeExpiry(periods = [], now = Date.now()) {
  const list = (periods || []).filter((p) => Number(p?.seat_count || 0) > 0 && p?.ends_at);
  const running = list.filter((p) => ms(p.starts_at, 0) <= now && ms(p.ends_at, 0) > now);
  const soon = running
    .filter((p) => ms(p.ends_at, 0) - now <= ALERT_WINDOW_DAYS * DAY)
    .sort((a, b) => ms(a.ends_at, 0) - ms(b.ends_at, 0));
  if (soon.length === 0) return null;

  const endMs = ms(soon[0].ends_at, 0);
  const seatsBefore = seatsAt(list, endMs - 1);
  const seatsAfter = seatsAt(list, endMs + 60 * 1000);
  if (seatsAfter >= seatsBefore) return null;

  const expiringHere = soon.filter((p) => Math.abs(ms(p.ends_at, 0) - endMs) < 60 * 1000);
  const first = expiringHere[0];
  const spanDays = Math.max(1, Math.round((ms(first.ends_at, 0) - ms(first.starts_at, endMs - 30 * DAY)) / DAY));
  const months = [1, 3, 6, 12].reduce((best, m) => (Math.abs(m * 30 - spanDays) < Math.abs(best * 30 - spanDays) ? m : best), 1);
  const daysLeft = Math.max(1, Math.ceil((endMs - now) / DAY));

  return {
    endsAt: new Date(endMs).toISOString(),
    daysLeft,
    seatsBefore,
    seatsAfter,
    shortfall: seatsBefore - seatsAfter,
    months,
    startDate: addDaysYmd(istYmd(endMs), 1),
    label: `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`,
  };
}
