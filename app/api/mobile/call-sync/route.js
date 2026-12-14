import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const BUCKET = "call-recordings";
const MAX_BYTES = 60 * 1024 * 1024;
const OWN_ONLY_ROLES = new Set(["agent", "telecaller", "caller"]);
const GLOBAL_ROLES = new Set(["super_admin", "billing", "support", "noc", "provisioning", "platform_ops"]);

const last10 = (s) => String(s || "").replace(/\D/g, "").slice(-10);
const role = (p) => String(p?.role || "").trim().toLowerCase();
const EXT = {
  "audio/mp4": "m4a", "audio/m4a": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac",
  "audio/amr": "amr", "audio/3gpp": "3gp", "audio/mpeg": "mp3", "audio/wav": "wav",
  "audio/x-wav": "wav", "audio/ogg": "ogg", "audio/opus": "opus",
};

async function authed(req, supabase) {
  const c = await getCallerProfile(req, supabase);
  if (c?.error || !c?.profile) {
    return { res: NextResponse.json({ error: c?.error || "Unauthorized" }, { status: c?.status || 401 }) };
  }
  return { user: c.user, profile: c.profile };
}

// Link recently synced device calls to the CRM call_logs row the agent saved
// (the agent usually saves the disposition AFTER the call, so linking happens lazily).
async function linkRecent(supabase, tenantId) {
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  let q = supabase
    .from("device_calls")
    .select("id,agent_id,phone,started_at,duration_seconds")
    .is("call_log_id", null)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(25);
  if (tenantId) q = q.eq("tenant_id", String(tenantId));
  const { data: rows } = await q;
  for (const d of rows || []) {
    const start = new Date(d.started_at || Date.now()).getTime();
    const { data: cands } = await supabase
      .from("call_logs")
      .select("id,lead_id,phone,created_at")
      .eq("agent_id", d.agent_id)
      .gte("created_at", new Date(start - 2 * 60e3).toISOString())
      .lte("created_at", new Date(start + (d.duration_seconds || 0) * 1000 + 6 * 3600e3).toISOString())
      .order("created_at", { ascending: true })
      .limit(20);
    const matches = (cands || []).filter((c) => last10(c.phone) === last10(d.phone));
    if (!matches.length) continue;
    const { data: taken } = await supabase
      .from("device_calls")
      .select("call_log_id")
      .in("call_log_id", matches.map((m) => String(m.id)));
    const used = new Set((taken || []).map((t) => t.call_log_id));
    const pick = matches.find((m) => !used.has(String(m.id)));
    if (pick) {
      await supabase
        .from("device_calls")
        .update({ call_log_id: String(pick.id), lead_id: pick.lead_id ? String(pick.lead_id) : null })
        .eq("id", d.id);
    }
  }
}

// App -> server. action "register" (default) saves the call and returns a one-time upload URL
// for the recording; action "confirm" marks the recording as uploaded.
export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return NextResponse.json({ error: "Server not configured." }, { status: 500 });
    const a = await authed(req, supabase);
    if (a.res) return a.res;
    const { user, profile } = a;
    const body = await req.json().catch(() => ({}));

    if (body.action === "confirm") {
      const { data: row } = await supabase
        .from("device_calls").select("id,agent_id,recording_path").eq("id", String(body.id || "")).maybeSingle();
      if (!row || row.agent_id !== user.id || !row.recording_path) {
        return NextResponse.json({ error: "Not found." }, { status: 404 });
      }
      const i = row.recording_path.lastIndexOf("/");
      const { data: found } = await supabase.storage
        .from(BUCKET)
        .list(row.recording_path.slice(0, i), { search: row.recording_path.slice(i + 1), limit: 1 });
      if (!found?.length) return NextResponse.json({ error: "Upload not found." }, { status: 409 });
      await supabase.from("device_calls").update({ recording_status: "uploaded" }).eq("id", row.id);
      return NextResponse.json({ ok: true });
    }

    const deviceCallId = String(body.device_call_id || "").trim();
    const digits = String(body.phone || "").replace(/\D/g, "");
    if (!deviceCallId || deviceCallId.length > 128 || digits.length < 5) {
      return NextResponse.json({ error: "device_call_id and a valid phone are required." }, { status: 400 });
    }
    const direction = ["outgoing", "incoming", "missed"].includes(body.direction) ? body.direction : "outgoing";
    const startedAt = new Date(Number(body.started_at_ms) || Date.now()).toISOString();
    const duration = Math.max(0, Math.min(86400, Number(body.duration_seconds) || 0));
    const mime = String(body.mime || "").toLowerCase();
    const size = Number(body.size) || 0;
    const wantsUpload = body.has_recording === true && mime.startsWith("audio/") && size > 0 && size <= MAX_BYTES;
    const tenantId = profile.tenant_id ? String(profile.tenant_id) : null;

    const { data: existing } = await supabase
      .from("device_calls").select("id,recording_status")
      .eq("agent_id", user.id).eq("device_call_id", deviceCallId).maybeSingle();

    let rowId = existing?.id;
    if (!rowId) {
      const { data: created, error } = await supabase
        .from("device_calls")
        .insert({
          tenant_id: tenantId, agent_id: user.id, device_call_id: deviceCallId,
          phone: digits, direction, started_at: startedAt, duration_seconds: duration,
          device_info: body.device_info && typeof body.device_info === "object" ? body.device_info : {},
        })
        .select("id").single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      rowId = created.id;
    }

    if (!wantsUpload || existing?.recording_status === "uploaded") {
      return NextResponse.json({ ok: true, id: rowId, upload: null });
    }

    const ext = EXT[mime] || "bin";
    const safeId = deviceCallId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const path = `${tenantId || "none"}/${user.id}/${safeId}.${ext}`;
    const { data: signed, error: sErr } = await supabase.storage
      .from(BUCKET).createSignedUploadUrl(path, { upsert: true });
    if (sErr || !signed?.signedUrl) {
      return NextResponse.json({ error: sErr?.message || "Could not prepare upload." }, { status: 500 });
    }
    await supabase.from("device_calls")
      .update({ recording_path: path, recording_mime: mime, recording_size: size, recording_status: "pending" })
      .eq("id", rowId);

    return NextResponse.json({ ok: true, id: rowId, upload: { url: signed.signedUrl, content_type: mime } });
  } catch (err) {
    return NextResponse.json({ error: err?.message || "Sync failed." }, { status: 500 });
  }
}

// CRM web -> server: list synced calls (with playable recording links) for a lead or call log.
export async function GET(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return NextResponse.json({ error: "Server not configured." }, { status: 500 });
    const a = await authed(req, supabase);
    if (a.res) return a.res;
    const { user, profile } = a;

    const sp = new URL(req.url).searchParams;
    const r = role(profile);
    const requestedTenant = sp.get("tenant_id") || "";
    const tenantId = GLOBAL_ROLES.has(r) ? requestedTenant || profile.tenant_id : profile.tenant_id;

    await linkRecent(supabase, tenantId);

    let q = supabase.from("device_calls").select("*").order("started_at", { ascending: false }).limit(200);
    if (tenantId) q = q.eq("tenant_id", String(tenantId));
    if (OWN_ONLY_ROLES.has(r)) q = q.eq("agent_id", user.id);
    if (sp.get("lead_id")) q = q.eq("lead_id", String(sp.get("lead_id")));
    if (sp.get("call_log_id")) q = q.eq("call_log_id", String(sp.get("call_log_id")));
    const { data, error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const calls = await Promise.all(
      (data || []).map(async (d) => {
        let recording_url = null;
        if (d.recording_status === "uploaded" && d.recording_path) {
          const { data: s } = await supabase.storage.from(BUCKET).createSignedUrl(d.recording_path, 6 * 3600);
          recording_url = s?.signedUrl || null;
        }
        const { recording_path, device_info, ...safe } = d;
        return { ...safe, recording_url };
      })
    );
    return NextResponse.json({ ok: true, calls });
  } catch (err) {
    return NextResponse.json({ error: err?.message || "Failed to load calls." }, { status: 500 });
  }
}
