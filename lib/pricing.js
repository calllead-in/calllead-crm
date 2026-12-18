// ONE place for licence pricing. Used by the public Pricing page, the portal's licence calculator and the
// server (app/api/transactions) that works out the amount to pay. Change a rate here and all three follow.
// Prices are in rupees per user per month. Longer plans get a lower monthly rate.

export const DURATION_TIERS = [1, 3, 6, 12];

export const DURATION_OPTIONS = [
  { months: 1, label: "1 Month" },
  { months: 3, label: "3 Months" },
  { months: 6, label: "6 Months" },
  { months: 12, label: "12 Months" },
];

export const PRICING_SLABS = [
  { minUsers: 1, maxUsers: 9, label: "1–9 Users", rates: { 1: 1000, 3: 900, 6: 800, 12: 700 } },
  { minUsers: 10, maxUsers: 49, label: "10–49 Users", rates: { 1: 950, 3: 850, 6: 750, 12: 650 } },
  { minUsers: 50, maxUsers: 99, label: "50–99 Users", rates: { 1: 900, 3: 800, 6: 700, 12: 600 } },
  { minUsers: 100, maxUsers: Infinity, label: "100+ Users", rates: { 1: 800, 3: 750, 6: 650, 12: 550 } },
];

export function slabFor(users) {
  const n = Math.max(1, Math.floor(Number(users) || 1));
  return PRICING_SLABS.find((s) => n >= s.minUsers && n <= s.maxUsers) || PRICING_SLABS[PRICING_SLABS.length - 1];
}

export function rateFor(slab, months) {
  if (DURATION_TIERS.includes(months)) return slab.rates[months];
  const lower = [...DURATION_TIERS].reverse().find((m) => m <= months) || 1;
  const upper = DURATION_TIERS.find((m) => m >= months) || 12;
  if (lower === upper) return slab.rates[lower];
  const ratio = (months - lower) / (upper - lower);
  return Math.round(slab.rates[lower] + (slab.rates[upper] - slab.rates[lower]) * ratio);
}

export function computeLicenseQuote(usersInput, monthsInput) {
  const users = Math.max(1, Math.floor(Number(usersInput) || 1));
  const months = Math.max(1, Math.floor(Number(monthsInput) || 1));
  const slab = slabFor(users);
  const ratePerMonth = rateFor(slab, months);
  const perUserTotal = ratePerMonth * months;
  return {
    users,
    months,
    durationDays: months * 30,
    slabLabel: slab.label,
    ratePerMonth,
    perUserTotal,
    totalAmount: perUserTotal * users,
  };
}

export function formatINR(amount = 0) {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(amount || 0));
  } catch {
    return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
  }
}

// What every plan includes (shown on the website).
export const PLAN_INCLUDES = [
  "Lead management, campaigns, dispositions and follow-ups",
  "Android app with call log sync and laptop-to-mobile actions",
  "Roles: tenant admin, supervisor, team leader, agent",
  "Reports, call duration and agent tracking",
  "CSV upload and download of leads and calls",
];
