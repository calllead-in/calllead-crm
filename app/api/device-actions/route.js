import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { resolveLeadScope, applyLeadScope } from "@/lib/leadScope";
import { isFcmConfigured, sendAndroidActionNotification } from "@/lib/fcmPush";

export const dynamic = "force-dynamic";

const TYPES = new Set(["call", "sms", "whatsapp", "email"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json = (body, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const s = (v, max) => String(v ?? "").slice(0, max);

// GET /api/device-actions  -> { mobile_online, last_seen_at }
// "Mobile Online" = this agent has a mobile session or linked phone that was active in the last few minutes.
// Returns no phone numbers or device identifiers.
export async function GET(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return json({ error: "Server not configured." }, 500);
    const caller = await getCallerProfile(req, supabase);
    if (caller?.error || !caller?.profile) return json({ error: caller?.error || "Unauthorized" }, caller?.status || 401);
    const uid = String(caller.user.id);
    // The Android app is the portal inside a WebView; while it is open it heartbeats every ~45 s into
    // user_session_logs with device_type = "mobile". Anything older than 3 minutes counts as offline.
    const cutoff = new Date(Date.now() - 3 * 60_000).toISOString();
    const { data: rows } = await supabase
      .from("user_session_logs").select("last_seen_at")
      .eq("user_id", uid).eq("device_type", "mobile").eq("status", "active")
      .gte("last_seen_at", cutoff).order("last_seen_at", { ascending: false }).limit(1);
    const last = rows?.[0]?.last_seen_at || null;
    let diagnostic = null;
    if (!last) {
      // Why is the phone not "online"? Show the newest mobile session of this user (no secrets).
      const { data: any } = await supabase
        .from("user_session_logs").select("status,last_seen_at,logged_in_at,end_reason")
        .eq("user_id", uid).eq("device_type", "mobile").order("logged_in_at", { ascending: false }).limit(1);
      diagnostic = any?.[0]
        ? { newest_mobile_session: any[0], note: "A mobile session exists but is not active or has no heartbeat in the last 3 minutes." }
        : { newest_mobile_session: null, note: "No mobile session was ever registered for this user. The phone app has not signed in with this build, or it is not reporting device_type=mobile." };
    }
    // A linked phone with a push token can be reached even when the app is closed (notification-bar actions).
    let pushCapable = false;
    if (isFcmConfigured()) {
      const { data: pd } = await supabase.from("mobile_devices").select("id")
        .eq("user_id", uid).is("revoked_at", null).not("fcm_token", "is", null).limit(1);
      pushCapable = Boolean(pd?.length);
    }
    return json({ ok: true, mobile_online: Boolean(last) || pushCapable, app_open: Boolean(last), push_capable: pushCapable, last_seen_at: last, diagnostic });
  } catch (err) {
    return json({ ok: false, mobile_online: false, error: safeMsg(err, "Status unavailable.") }, 200);
  }
}

// POST /api/device-actions  { action_type, lead_id?, project_id?, phone?, payload? }
// Laptop -> the agent's own linked Android phone. For leads the phone number (and email) is resolved
// SERVER-SIDE from the lead, so a laptop never needs to know it when hide_phone_numbers is on.
export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return json({ error: "Server not configured." }, 500);
    const caller = await getCallerProfile(req, supabase); // web login only
    if (caller?.error || !caller?.profile) return json({ error: caller?.error || "Unauthorized" }, caller?.status || 401);
    const { user, profile } = caller;
    const tenantId = profile.tenant_id ? String(profile.tenant_id) : "";
    if (!tenantId) return json({ error: "No company is linked to this account." }, 403);

    const body = await req.json().catch(() => ({}));
    const actionType = String(body.action_type || "").trim().toLowerCase();
    if (!TYPES.has(actionType)) return json({ error: "action_type must be call, sms, whatsapp or email." }, 400);

    const inPayload = body.payload && typeof body.payload === "object" && !Array.isArray(body.payload) ? body.payload : {};
    const payload = {
      ...(inPayload.message != null ? { message: s(inPayload.message, 4000) } : {}),
      ...(inPayload.subject != null ? { subject: s(inPayload.subject, 300) } : {}),
      ...(inPayload.body != null ? { body: s(inPayload.body, 10000) } : {}),
      ...(inPayload.template_id != null ? { template_id: s(inPayload.template_id, 64) } : {}),
    };

    // Resolve the lead (same tenant, visible to this user) and its campaign's privacy setting.
    let lead = null;
    let project = null;
    const leadId = String(body.lead_id || "").trim();
    if (leadId) {
      if (!UUID_RE.test(leadId)) return json({ error: "Invalid lead_id." }, 400);
      const scope = await resolveLeadScope(supabase, user.id, profile.role, tenantId);
      const { data } = await applyLeadScope(
        supabase.from("leads").select("*").eq("tenant_id", tenantId).eq("id", leadId), scope).maybeSingle();
      if (!data) return json({ error: "Lead not found." }, 404);
      lead = data;
      if (lead.project_id) {
        const { data: p } = await supabase.from("projects").select("id,name,hide_phone_numbers")
          .eq("tenant_id", tenantId).eq("id", lead.project_id).maybeSingle();
        project = p;
      }
    }
    const hide = Boolean(project?.hide_phone_numbers);

    let phone = null;
    if (actionType === "email") {
      const to = lead?.email || s(inPayload.to, 200).trim();
      if (!to || !to.includes("@")) return json({ error: "No email address available for this action." }, 400);
      payload.to = to;
    } else {
      // Lead given: the number comes from the lead. The client may only pick one of THAT lead's own
      // numbers (e.g. a secondary phone); any other number it sends is ignored.
      let raw = lead ? lead.phone : body.phone;
      if (lead && body.phone) {
        const want = String(body.phone).replace(/\D/g, "").slice(-10);
        const own = new Set([
          String(lead.phone || "").replace(/\D/g, "").slice(-10),
          ...(Array.isArray(lead.phones_normalized) ? lead.phones_normalized.map((p) => String(p).replace(/\D/g, "").slice(-10)) : []),
        ]);
        if (want.length === 10 && own.has(want)) raw = body.phone;
      }
      phone = String(raw || "").replace(/[^\d+]/g, "").slice(0, 20);
      if (phone.replace(/\D/g, "").length < 7) return json({ error: "A valid phone number is required." }, 400);
    }

    // Target: this agent's most recently used, non-revoked linked phone that has a push token.
    const { data: devices } = await supabase
      .from("mobile_devices").select("id,last_used_at,created_at,fcm_token")
      .eq("user_id", String(user.id)).is("revoked_at", null)
      .order("last_used_at", { ascending: false, nullsFirst: false }).limit(10);
    // The app delivers actions to this user's signed-in phone; a linked-device row is helpful but not required.
    const device = devices?.find((d) => d.fcm_token) || devices?.[0] || null;

    const { data: row, error } = await supabase
      .from("device_actions")
      .insert({
        tenant_id: tenantId, user_id: user.id, action_type: actionType,
        lead_id: lead ? String(lead.id) : null,
        project_id: lead?.project_id ? String(lead.project_id) : body.project_id ? s(body.project_id, 64) : null,
        phone,
        payload: { ...payload, target_device_id: device ? String(device.id) : null, phone_hidden: hide },
        source_device_type: "web", target_device_type: "mobile",
        source_device_id: body.source_device_id ? s(body.source_device_id, 100) : null,
        status: "pending",
      })
      .select("id,action_type,status,expires_at,created_at")
      .single();
    if (error) return json({ error: safeMsg(error) }, 400);

    // Always push when the phone has a token: a recent heartbeat does not prove the app is on screen
    // (it stays "fresh" for 3 minutes after the app is minimised or the screen is locked).
    const cutoff = new Date(Date.now() - 3 * 60_000).toISOString();
    const { data: live } = await supabase.from("user_session_logs").select("id")
      .eq("user_id", String(user.id)).eq("device_type", "mobile").eq("status", "active")
      .gte("last_seen_at", cutoff).limit(1);
    const appOpen = Boolean(live?.length);

    let push = "no_token";
    let pushError = "";
    if (!isFcmConfigured()) push = "not_configured";
    else if (device?.fcm_token) {
      const r = await sendAndroidActionNotification({
        fcmToken: device.fcm_token, actionId: row.id, actionType, phone: phone || "",
        leadId: lead ? String(lead.id) : "", leadName: lead?.full_name || lead?.name || "Customer",
        campaignName: project?.name || "",
        bodyText: payload.message || payload.body || "", subject: payload.subject || "", emailTo: payload.to || "",
        phoneHidden: hide,
      });
      if (r.ok) {
        push = "sent";
        // Leave it "pending" while the app is open so the in-app card shows it too.
        if (!appOpen) await supabase.from("device_actions").update({ status: "delivered", delivered_at: new Date().toISOString() }).eq("id", row.id);
      } else {
        push = "failed";
        pushError = r.error || "";
        console.warn("[device-actions] push failed:", r.status || "", pushError);
        if (r.unregistered) await supabase.from("mobile_devices").update({ fcm_token: null }).eq("id", device.id);
      }
    }

    if (!appOpen && push !== "sent") {
      const why = push === "not_configured" ? "Firebase is not configured on the server."
        : push === "no_token" ? "No push token from your phone. Open the Android app once."
        : `Push failed: ${pushError}`;
      return json({ error: `Phone not reachable. ${why}`, push }, 409);
    }

    return json({ ok: true, action: row, device_id: device?.id || null, phone_hidden: hide, push }, 201);
  } catch (err) {
    return json({ error: safeMsg(err, "Could not dispatch action.") }, 500);
  }
}
