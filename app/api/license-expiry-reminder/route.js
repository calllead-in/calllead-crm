import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { loadExpiryOverview, sendLicenseReminder, REMINDER_ROLES } from "@/lib/licenseReminders";

export const dynamic = "force-dynamic";

function guard(caller) {
  if (caller.error) return NextResponse.json({ error: caller.error }, { status: caller.status });
  const p = caller.profile;
  const role = String(p?.role || "").toLowerCase();
  const ok = REMINDER_ROLES.has(role) && (role === "super_admin" || !p.tenant_id);
  return ok ? null : NextResponse.json({ error: "Not allowed" }, { status: 403 });
}

async function attachTransactionDates(supabase, periods) {
  const ids = [...new Set(periods.map((p) => p.transaction_id).filter(Boolean))];
  const map = new Map();
  if (ids.length) {
    let res = await supabase.from("transactions").select("id, transaction_date, paid_at, created_at").in("id", ids);
    if (res.error) res = await supabase.from("transactions").select("id, paid_at, created_at").in("id", ids);
    for (const t of res.data || []) map.set(String(t.id), t.transaction_date || t.paid_at || t.created_at || null);
  }
  return periods.map((p) => ({ ...p, transaction_date: p.transaction_id ? map.get(String(p.transaction_id)) || null : null }));
}

// GET  -> expiring licences (all tenants) + summary. ?include=licenses adds the full licence history of ALL tenants.
export async function GET(req) {
  try {
    const supabase = getServiceSupabase();
    const caller = await getCallerProfile(req, supabase);
    const denied = guard(caller);
    if (denied) return denied;

    const { items, summary } = await loadExpiryOverview(supabase);
    const out = { items, summary };

    if (new URL(req.url).searchParams.get("include") === "licenses") {
      const [{ data: periods }, { data: tenants }] = await Promise.all([
        supabase.from("license_periods")
          .select("id, tenant_id, transaction_id, seat_count, starts_at, ends_at, reason, created_at")
          .order("starts_at", { ascending: false }).limit(2000),
        supabase.from("tenants").select("id, name"),
      ]);
      const names = new Map((tenants || []).map((t) => [String(t.id), t.name]));
      const withDates = await attachTransactionDates(supabase, periods || []);
      out.licenses = withDates.map((p) => ({ ...p, tenant_name: names.get(String(p.tenant_id)) || null }));
    }
    return NextResponse.json(out);
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Server error") }, { status: 500 });
  }
}

// POST { license_period_id, to_email? } -> send the reminder for the current "days left" stage.
export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    const caller = await getCallerProfile(req, supabase);
    const denied = guard(caller);
    if (denied) return denied;

    const body = await req.json().catch(() => ({}));
    if (!body?.license_period_id) return NextResponse.json({ error: "license_period_id is required" }, { status: 400 });

    const r = await sendLicenseReminder({
      supabase, licensePeriodId: body.license_period_id, mode: "manual", actor: caller.profile, toEmail: body.to_email || "",
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status || 400 });
    return NextResponse.json(r);
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Server error") }, { status: 500 });
  }
}
