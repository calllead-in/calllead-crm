// Saves a website visitor's acceptance of the privacy and cookie policy (DPDP Act).
import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { rateLimit, clientIp } from "@/lib/rateLimit";
import { POLICY_VERSION } from "@/lib/accountSecurity.server";

export const dynamic = "force-dynamic";

const fail = (error, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req) {
  const supabase = getServiceSupabase();
  const ip = clientIp(req);
  if (!(await rateLimit(supabase, `consent:${ip}`, 20, 600))) return fail("Too many requests.", 429);
  const body = await req.json().catch(() => ({}));
  const visitorId = String(body.visitor_id || "");
  if (!/^[0-9a-zA-Z-]{8,64}$/.test(visitorId)) return fail("Bad request.");

  // The user ID is recorded only when the sign-in token checks out.
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const user = token ? (await supabase.auth.getUser(token)).data?.user : null;

  const { error } = await supabase.from("consent_records").insert({
    visitor_id: visitorId,
    policy_version: POLICY_VERSION,
    source: "website",
    page: String(body.page || "").slice(0, 300),
    ip: String(ip || "").slice(0, 64),
    user_agent: String(req.headers.get("user-agent") || "").slice(0, 300),
    user_id: user?.id || null,
    email: user?.email || null,
  });
  return error ? fail("Could not save.", 500) : NextResponse.json({ ok: true });
}
