import { NextResponse } from "next/server";
import { safeMsg } from "@/lib/apiError";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { isDue } from "@/lib/reportSchedule";
import { runSchedule } from "@/lib/reportEmail.server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Called by Vercel Cron (daily) and optionally a database timer, with "Authorization: Bearer <CRON_SECRET>".
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from("report_schedules").select("*").eq("active", true)
      .order("last_sent_at", { ascending: true, nullsFirst: true }).limit(1000);
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 500 });

    const started = Date.now();
    const result = { sent: 0, failed: 0, left: 0 };
    for (const s of data.filter((x) => isDue(x, started))) {
      if (Date.now() - started > 45000) { result.left += 1; continue; } // picked up by the next run
      const r = await runSchedule(supabase, s);
      if (r.ok) result.sent += 1;
      else result.failed += 1;
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err) }, { status: 500 });
  }
}
