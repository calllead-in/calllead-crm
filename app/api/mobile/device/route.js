import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getServiceSupabase, getCallerProfile, extractBearerToken } from "@/lib/supabaseServer";
import { DEVICE_PREFIX, hashDeviceToken, forgetDeviceToken } from "@/lib/mobileAuth";

export const dynamic = "force-dynamic";

const json = (body, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

// POST: a signed-in user links THIS phone. Needs the normal login token (not a device token).
// Returns a device token ONCE; the app keeps it encrypted on the phone.
export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    if (extractBearerToken(req).startsWith(DEVICE_PREFIX)) {
      return json({ error: "Sign in to link this phone." }, 400);
    }
    const c = await getCallerProfile(req, supabase);
    if (c?.error || !c?.profile) return json({ error: c?.error || "Unauthorized" }, c?.status || 401);

    const body = await req.json().catch(() => ({}));
    const installId = String(body.install_id || "").trim();
    if (installId.length < 8 || installId.length > 80) return json({ error: "install_id is required." }, 400);

    // A phone has one active user at a time: unlink whatever was linked on this installation before.
    await supabase
      .from("mobile_devices")
      .update({ revoked_at: new Date().toISOString() })
      .eq("install_id", installId)
      .is("revoked_at", null);

    const token = DEVICE_PREFIX + randomBytes(32).toString("base64url");
    const { data, error } = await supabase
      .from("mobile_devices")
      .insert({
        user_id: String(c.user.id),
        tenant_id: c.profile.tenant_id ? String(c.profile.tenant_id) : null,
        install_id: installId,
        token_hash: hashDeviceToken(token),
        label: String(body.label || "").slice(0, 80) || null,
        app_version: String(body.app_version || "").slice(0, 20) || null,
      })
      .select("id")
      .single();
    if (error) return json({ error: safeMsg(error) }, 400);
    return json({ ok: true, token, device_id: data.id });
  } catch (e) {
    return json({ error: safeMsg(e, "Could not link device.") }, 500);
  }
}

// DELETE: unlink this phone (send its device token).
export async function DELETE(req) {
  try {
    const supabase = getServiceSupabase();
    const token = extractBearerToken(req);
    if (!token.startsWith(DEVICE_PREFIX)) return json({ error: "Device token required." }, 400);
    await supabase
      .from("mobile_devices")
      .update({ revoked_at: new Date().toISOString() })
      .eq("token_hash", hashDeviceToken(token));
    forgetDeviceToken(token);
    return json({ ok: true });
  } catch (e) {
    return json({ error: safeMsg(e, "Could not unlink device.") }, 500);
  }
}
