import { enqueueGet, jobHeaders, queueOn, verifyJob } from "@/lib/queue";
import { NextResponse } from "next/server";
import { secureEqual } from "@/lib/secureCompare";
import { safeMsg } from "@/lib/apiError";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { isDue } from "@/lib/reportSchedule";
import { runSchedule } from "@/lib/reportEmail.server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Called by Vercel Cron (daily) and optionally a database timer, with "Authorization: Bearer <CRON_SECRET>".
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  const jobId = new URL(req.url).searchParams.get("job");
  if (jobId) return runQueued(req, jobId, secret);
  if (!secret || !secureEqual(req.headers.get("authorization"), `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from("report_schedules").select("*").eq("active", true)
      .order("last_sent_at", { ascending: true, nullsFirst: true }).limit(1000);
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 500 });

    const started = Date.now();
    const result = { sent: 0, failed: 0, left: 0, queued: 0 };
    for (const s of data.filter((x) => isDue(x, started))) {
      if (Date.now() - started > 45000) { result.left += 1; continue; } // picked up by the next run
      if (queueOn()) {
        const job = `report-email:${s.id}`;
        const state = await enqueueGet({
          path: `/api/cron/report-emails?job=${encodeURIComponent(s.id)}`,
          headers: jobHeaders(job, secret),
          dedupeId: `report-email-${s.id}-${new Date(started).toISOString().slice(0, 10)}`,
        });
        if (state === "queued") { result.queued += 1; continue; }
        if (state === "unknown") { result.left += 1; continue; } // may be queued: do not send twice
      }
      const r = await runSchedule(supabase, s);
      if (r.ok) result.sent += 1;
      else result.failed += 1;
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err) }, { status: 500 });
  }
}

// One schedule, called back by the queue. isDue is checked again so a repeat delivery sends nothing.
async function runQueued(req, id, secret) {
  if (!verifyJob(req, `report-email:${id}`, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase.from("report_schedules").select("*").eq("id", id).eq("active", true).maybeSingle();
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 500 });
    if (!data || !isDue(data, Date.now())) return NextResponse.json({ skipped: true });
    const r = await runSchedule(supabase, data);
    return NextResponse.json({ sent: r.ok ? 1 : 0, failed: r.ok ? 0 : 1 });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err) }, { status: 500 });
  }
}
