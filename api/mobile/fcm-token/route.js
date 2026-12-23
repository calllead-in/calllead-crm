import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getMobileCaller } from "@/lib/mobileAuth";

export const dynamic = "force-dynamic";
const json = (body, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

// POST /api/mobile/fcm-token  { fcm_token }   (phone's device token). Keeps the push token of this linked phone
// current so laptop actions can reach it while the app is closed. A token belongs to one device at a time.
export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return json({ error: "Server not configured." }, 500);
    const c = await getMobileCaller(req, supabase);
    if (c?.error || !c?.user) return json({ error: c?.error || "Unauthorized" }, c?.status || 401);
    if (!c.device_id) return json({ error: "Device token required." }, 400);
    const token = String((await req.json().catch(() => ({}))).fcm_token || "").trim();
    if (token.length < 20 || token.length > 4096) return json({ error: "fcm_token is required." }, 400);
    const now = new Date().toISOString();
    await supabase.from("mobile_devices").update({ fcm_token: null }).eq("fcm_token", token).neq("id", c.device_id);
    const { error } = await supabase
      .from("mobile_devices")
      .update({ fcm_token: token, fcm_token_updated_at: now, last_seen_at: now })
      .eq("id", c.device_id).eq("user_id", String(c.user.id)).is("revoked_at", null);
    if (error) return json({ error: safeMsg(error) }, 400);
    return json({ ok: true });
  } catch (e) {
    return json({ error: safeMsg(e, "Could not save push token.") }, 500);
  }
}
