import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import crypto from "crypto";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getMobileCaller } from "@/lib/mobileAuth";
import { touchUser } from "@/lib/accountSecurity.server";

export const dynamic = "force-dynamic";

// Dual-device rule: restricted roles may hold ONE "web" and ONE "mobile" session at the same time.
// A new login only supersedes the previous session of the SAME device_type.
const SINGLE_SESSION_ROLES = new Set(["agent", "supervisor", "team_lead", "team_leader", "tl"]);
const normalizeRole = (r) => String(r || "").trim().toLowerCase();
const isSingleSessionRole = (r) => SINGLE_SESSION_ROLES.has(normalizeRole(r));
const TOKEN_COL = { web: "active_web_session_token", mobile: "active_mobile_session_token" };

function getClientIp(req) {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

// Token the server expects for this device type. Web falls back to the legacy single-token column
// so sessions created before the migration keep working until they log in again.
function expectedToken(profile, deviceType) {
  const t = profile[TOKEN_COL[deviceType]];
  return t || (deviceType === "web" ? profile.active_session_token : null) || null;
}

// ONE place that talks to the register_device_session SQL function.
// If its parameter names differ from the ones below, only this helper needs to change.
// If the RPC is missing / mismatched we fall back to the equivalent direct column update.
async function registerDeviceSession(supabase, a) {
  const { error } = await supabase.rpc("register_device_session", {
    p_user_id: a.userId,
    p_device_type: a.deviceType,
    p_session_token: a.token,
    p_device_info: a.deviceInfo,
    p_device_id: a.deviceId,
    p_device_name: a.deviceName,
    p_fcm_token: a.fcmToken,
  });
  if (!error) return null;
  console.warn("[auth/session] register_device_session RPC failed, using direct update:", error.message);
  const patch = { [TOKEN_COL[a.deviceType]]: a.token };
  if (a.deviceType === "web") {
    patch.active_session_token = a.token; // legacy mirror for code that still reads it
    patch.active_session_started_at = a.nowIso;
    patch.active_session_device = a.deviceInfo;
  }
  const { error: upErr } = await supabase.from("profiles").update(patch).eq("id", a.userId);
  return upErr || null;
}

// True when the user's OTHER device type (laptop for the phone, phone for the laptop) has a live session
// that checked in recently. The phone uses this to stay signed in while the agent is working on the laptop,
// so alerts sent from the laptop can still be received.
async function peerIsActive(supabase, userId, deviceType) {
  try {
    const other = deviceType === "mobile" ? "web" : "mobile";
    const cutoff = new Date(Date.now() - 5 * 60_000).toISOString();
    const { data } = await supabase.from("user_session_logs").select("id")
      .eq("user_id", userId).eq("device_type", other).eq("status", "active")
      .gte("last_seen_at", cutoff).limit(1);
    return Boolean(data?.length);
  } catch {
    return false;
  }
}

export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    // Accepts the normal login JWT (laptop / app sign-in) or the phone's device token.
    const caller = await getMobileCaller(req, supabase);
    if (caller.error) return NextResponse.json({ error: caller.error }, { status: caller.status || 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "").trim();
    const userId = String(caller.profile.id || "").trim();
    const sessionToken = String(body.session_token || "").trim().slice(0, 100);
    const deviceType = caller.device_id
      ? "mobile"
      : String(body.device_type || "web").trim().toLowerCase() === "mobile" ? "mobile" : "web";
    const requestedReason = String(body.logout_reason || "manual").trim().toLowerCase();
    const logoutReason = requestedReason === "inactivity" ? "inactivity" : "manual";
    const deviceInfo = String(body.device_info || req.headers.get("user-agent") || "Unknown Device").slice(0, 300);
    const deviceId = String(body.device_id || caller.device_id || "").trim().slice(0, 100) || null;
    const deviceName = String(body.device_name || "").trim().slice(0, 100) || null;
    const fcmToken = String(body.fcm_token || "").trim().slice(0, 500) || null;
    const ipAddress = getClientIp(req);

    if (!userId) return NextResponse.json({ error: "Authenticated user profile not found." }, { status: 401 });

    const { data: profile, error: profErr } = await supabase
      .from("profiles")
      .select("id, tenant_id, role, active_session_token, active_session_device, active_web_session_token, active_mobile_session_token")
      .eq("id", userId)
      .maybeSingle();
    if (profErr || !profile) {
      return NextResponse.json({ error: safeMsg(profErr, "User profile not found.") }, { status: 404 });
    }

    const role = normalizeRole(profile.role);
    const restricted = isSingleSessionRole(role);
    const nowIso = new Date().toISOString();
    if (action !== "logout") await touchUser(supabase, userId);

    // 1. REGISTER (login)
    if (action === "register") {
      const prevToken = expectedToken(profile, deviceType);

      // Same phone opening the app again (app restart, coming back from WhatsApp / the dialer, a second
      // WebView instance): reuse its live session instead of superseding it. Otherwise the older instance
      // finds a "newer mobile login" and signs itself out, even though there is only one phone.
      if (restricted && deviceType === "mobile" && deviceId) {
        const { data: same } = await supabase.from("user_session_logs").select("id,session_token")
          .eq("user_id", userId).eq("device_type", "mobile").eq("status", "active").eq("device_id", deviceId)
          .order("logged_in_at", { ascending: false }).limit(1);
        const reuse = same?.[0]?.session_token;
        if (reuse) {
          if (prevToken !== reuse) await supabase.from("profiles").update({ [TOKEN_COL.mobile]: reuse }).eq("id", userId);
          await supabase.from("user_session_logs").update({ last_seen_at: nowIso }).eq("id", same[0].id);
          return NextResponse.json({
            ok: true, session_token: reuse, device_type: deviceType, single_session_enforced: true,
            previous_session_terminated: false, message: "Session resumed.",
          });
        }
      }

      const newToken = crypto.randomUUID();

      if (restricted) {
        // Supersede only this device type; the other device stays signed in.
        const { error: kickErr } = await supabase
          .from("user_session_logs")
          .update({ status: "kicked_out", ended_at: nowIso, end_reason: `Superseded by new ${deviceType} login from ${deviceInfo}` })
          .eq("user_id", userId).eq("status", "active").eq("device_type", deviceType);
        if (kickErr) return NextResponse.json({ error: `Failed to supersede previous ${deviceType} session: ${kickErr.message}` }, { status: 500 });

        const regErr = await registerDeviceSession(supabase, {
          userId, deviceType, token: newToken, deviceInfo, deviceId, deviceName, fcmToken, nowIso,
        });
        if (regErr) return NextResponse.json({ error: `Failed to register ${deviceType} session: ${regErr.message}` }, { status: 500 });
      }

      const { error: insertErr } = await supabase.from("user_session_logs").insert({
        user_id: userId, tenant_id: profile.tenant_id || null, role,
        session_token: newToken, device_info: deviceInfo, ip_address: ipAddress,
        status: "active", logged_in_at: nowIso, last_seen_at: nowIso,
        device_type: deviceType, device_id: deviceId, device_name: deviceName, fcm_token: fcmToken,
        single_session_enforced: restricted,
      });
      if (insertErr) return NextResponse.json({ error: `Failed to insert session log: ${insertErr.message}` }, { status: 500 });

      const replaced = restricted && Boolean(prevToken);
      return NextResponse.json({
        ok: true,
        session_token: newToken,
        device_type: deviceType,
        single_session_enforced: restricted,
        previous_session_terminated: replaced,
        message: replaced
          ? `Your previous ${deviceType} session has been logged out. Your other device is unaffected.`
          : "Session started.",
      });
    }

    // 2. VALIDATE (tab focus / periodic / app resume): compared against this device type's token only
    if (action === "validate") {
      if (!sessionToken) {
        return NextResponse.json({ ok: true, valid: false, device_type: deviceType, reason: "missing_token", message: "Session expired. Please sign in again." });
      }
      const expected = expectedToken(profile, deviceType);
      if (restricted && expected && expected !== sessionToken) {
        await supabase.from("user_session_logs")
          .update({ status: "kicked_out", ended_at: nowIso, end_reason: `${deviceType} session superseded by a newer ${deviceType} login` })
          .eq("user_id", userId).eq("session_token", sessionToken).eq("status", "active");
        return NextResponse.json({
          ok: true, valid: false, device_type: deviceType, reason: "kicked_out",
          message: `You have been logged out because a new ${deviceType} session was started on another ${deviceType === "mobile" ? "phone" : "device or tab"}.`,
        });
      }
      await supabase.from("user_session_logs")
        .update({ last_seen_at: nowIso })
        .eq("user_id", userId).eq("session_token", sessionToken).eq("status", "active");
      return NextResponse.json({ ok: true, valid: true, device_type: deviceType, single_session_enforced: restricted, peer_active: await peerIsActive(supabase, userId, deviceType) });
    }

    // 3. HEARTBEAT
    if (action === "heartbeat") {
      let q = supabase.from("user_session_logs").update({ last_seen_at: nowIso })
        .eq("user_id", userId).eq("status", "active").eq("device_type", deviceType);
      if (sessionToken) q = q.eq("session_token", sessionToken);
      await q;
      return NextResponse.json({ ok: true, device_type: deviceType, last_seen_at: nowIso, peer_active: await peerIsActive(supabase, userId, deviceType) });
    }

    // 4. LOGOUT: only ends this device type's session
    if (action === "logout") {
      const idle = logoutReason === "inactivity";
      let logQuery = supabase.from("user_session_logs")
        .update({
          status: idle ? "inactivity_logout" : "logged_out", ended_at: nowIso, logout_reason: logoutReason,
          end_reason: idle ? "Automatically logged out due to inactivity" : "User logged out manually",
        })
        .eq("user_id", userId).eq("status", "active").eq("device_type", deviceType);
      if (sessionToken) logQuery = logQuery.eq("session_token", sessionToken);
      await logQuery;
      // Website chat: a web sign-out (manual or idle) means this person can no longer take chats.
      if (deviceType === "web") {
        await supabase.from("chat_agent_presence").update({ is_available: false }).eq("user_id", userId).then(() => {}, () => {});
      }

      const current = expectedToken(profile, deviceType);
      if (!sessionToken || current === sessionToken) {
        const patch = { [TOKEN_COL[deviceType]]: null };
        if (deviceType === "web") Object.assign(patch, { active_session_token: null, active_session_started_at: null, active_session_device: null });
        await supabase.from("profiles").update(patch).eq("id", userId);
      }
      return NextResponse.json({ ok: true, device_type: deviceType, logout_reason: logoutReason });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: safeMsg(err, "Session check failed.") }, { status: 500 });
  }
}
