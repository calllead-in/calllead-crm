import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { secureEqual } from "@/lib/secureCompare";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { loadExpiryOverview, sendLicenseReminder, AUTO_STAGES } from "@/lib/licenseReminders";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Vercel Cron calls this daily with "Authorization: Bearer <CRON_SECRET>".
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !secureEqual(req.headers.get("authorization"), `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const supabase = getServiceSupabase();
    const { items } = await loadExpiryOverview(supabase);
    const result = { sent: 0, skipped: 0, failed: 0, no_email: 0, details: [] };
    for (const it of items) {
      if (!AUTO_STAGES.includes(it.stage) || it.state !== "needs") continue;
      if (!it.recipient.email) { result.no_email += 1; result.details.push({ tenant: it.tenant_name, error: "no email" }); continue; }
      const r = await sendLicenseReminder({ supabase, licensePeriodId: it.license_period_id, mode: "auto" });
      if (r.ok && r.sent) result.sent += 1;
      else if (r.ok) result.skipped += 1;
      else { result.failed += 1; result.details.push({ tenant: it.tenant_name, error: r.error }); }
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Server error") }, { status: 500 });
  }
}
