import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabaseServer";
import { getMobileCaller } from "@/lib/mobileAuth";
import { resolveLeadScope, applyLeadScope, teamUserIds } from "@/lib/leadScope";
import { recordingStorage } from "@/lib/recordingStorage";
import {
  AUDIO_EXT,
  MAX_RECORDING_BYTES,
  DEFAULT_TENANT_QUOTA_BYTES,
  DEFAULT_RETENTION_DAYS,
  ENFORCE_QUOTA,
} from "@/lib/recordingConfig";

export const dynamic = "force-dynamic";

const OWN_ONLY_ROLES = new Set(["agent", "telecaller", "caller"]);
const MANAGER_ROLES = new Set(["supervisor", "sv", "team_leader", "team_lead", "tl"]);
const GLOBAL_ROLES = new Set(["super_admin", "billing", "support", "noc", "provisioning", "platform_ops"]);
const FAIL_STATES = new Set(["failed", "not_found"]);
const MB = 1024 * 1024;

const last10 = (s) => String(s || "").replace(/\D/g, "").slice(-10);
const role = (p) => String(p?.role || "").trim().toLowerCase();
const mbText = (bytes) => `${Math.round((bytes / MB) * 10) / 10} MB`;

async function authed(req, supabase) {
  const c = await getMobileCaller(req, supabase);
  if (c?.error || !c?.profile) {
    return { res: NextResponse.json({ error: c?.error || "Unauthorized" }, { status: c?.status || 401 }) };
  }
  return { user: c.user, profile: c.profile };
}

// ---------------------------------------------------------------------------------------------
// Storage allowance for a company: its own row in tenant_storage, else the defaults.
// ---------------------------------------------------------------------------------------------
async function storageInfo(supabase, tenantId) {
  const key = String(tenantId || "");
  const info = {
    used_bytes: 0,
    files: 0,
    quota_bytes: DEFAULT_TENANT_QUOTA_BYTES,
    retention_days: DEFAULT_RETENTION_DAYS,
    enforced: ENFORCE_QUOTA,
  };
  if (!key) return info;
  try {
    const { data: row } = await supabase
      .from("tenant_storage").select("quota_bytes,retention_days").eq("tenant_id", key).maybeSingle();
    if (row?.quota_bytes) info.quota_bytes = Number(row.quota_bytes);
    if (row?.retention_days) info.retention_days = Number(row.retention_days);
  } catch { /* table not created yet: defaults */ }
  try {
    const { data, error } = await supabase.rpc("tenant_recording_usage", { p_tenant: key });
    if (!error && Array.isArray(data) && data[0]) {
      info.used_bytes = Number(data[0].bytes) || 0;
      info.files = Number(data[0].files) || 0;
    }
  } catch { /* function not created yet */ }
  return info;
}

// ---------------------------------------------------------------------------------------------
// Link synced device calls to the CRM call_logs row (or lead) they belong to.
// The agent usually saves the disposition AFTER the call, so linking happens lazily.
//  1) same agent + same phone + a call_log saved from just before the call to 48 h after it
//  2) otherwise, after 15 min, if exactly one lead in the company has that phone number
// ---------------------------------------------------------------------------------------------
async function linkRecent(supabase, tenantId) {
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  let q = supabase
    .from("device_calls")
    .select("id,tenant_id,agent_id,lead_id,phone,started_at,duration_seconds")
    .is("call_log_id", null)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(50);
  if (tenantId) q = q.eq("tenant_id", String(tenantId));
  const { data: rows } = await q;

  for (const d of rows || []) {
    const start = new Date(d.started_at || Date.now()).getTime();
    const { data: cands } = await supabase
      .from("call_logs")
      .select("id,lead_id,project_id,phone,created_at")
      .eq("agent_id", d.agent_id)
      .gte("created_at", new Date(start - 2 * 60e3).toISOString())
      .lte("created_at", new Date(start + (d.duration_seconds || 0) * 1000 + 48 * 3600e3).toISOString())
      .order("created_at", { ascending: true })
      .limit(30);
    const matches = (cands || []).filter((c) => last10(c.phone) === last10(d.phone));
    let linked = false;
    if (matches.length) {
      const { data: taken } = await supabase
        .from("device_calls").select("call_log_id").in("call_log_id", matches.map((m) => String(m.id)));
      const used = new Set((taken || []).map((t) => t.call_log_id));
      const pick = matches.find((m) => !used.has(String(m.id)));
      if (pick) {
        await supabase
          .from("device_calls")
          .update({
            call_log_id: String(pick.id),
            // keep a lead the agent already picked in the app if the call log has none
            lead_id: pick.lead_id ? String(pick.lead_id) : d.lead_id || null,
            ...(pick.project_id ? { project_id: String(pick.project_id) } : {}),
          })
          .eq("id", d.id);
        linked = true;
      }
    }
    if (linked || d.lead_id || !d.tenant_id || Date.now() - start < 15 * 60e3 || last10(d.phone).length < 10) continue;
    const { data: leads, error } = await supabase
      .from("leads")
      .select("id,project_id")
      .eq("tenant_id", String(d.tenant_id))
      .eq("phone_normalized", last10(d.phone))
      .limit(2);
    if (!error && leads?.length === 1) {
      await supabase
        .from("device_calls")
        .update({ lead_id: String(leads[0].id), project_id: leads[0].project_id ? String(leads[0].project_id) : null })
        .eq("id", d.id);
    }
  }
}

// Totals + per-agent counts for the sync dashboard.
async function summarize(supabase, tenantId, agentIds) {
  const allowed = agentIds ? new Set(agentIds.map(String)) : null;
  let rows = [];
  try {
    const { data, error } = await supabase.rpc("tenant_recording_summary", {
      p_tenant: String(tenantId || ""),
      p_agent: agentIds && agentIds.length === 1 ? String(agentIds[0]) : null,
    });
    if (!error && Array.isArray(data)) {
      rows = data.filter((r) => !allowed || allowed.has(String(r.agent_id))).map((r) => ({ agent_id: r.agent_id, state: r.state, calls: Number(r.calls) || 0, bytes: Number(r.bytes) || 0 }));
    } else throw new Error("rpc unavailable");
  } catch {
    let q = supabase.from("device_calls").select("agent_id,recording_status,recording_size").limit(5000);
    if (tenantId) q = q.eq("tenant_id", String(tenantId));
    if (agentIds) q = q.in("agent_id", agentIds);
    const { data } = await q;
    const map = new Map();
    for (const r of data || []) {
      const k = `${r.agent_id}|${r.recording_status || "none"}`;
      const cur = map.get(k) || { agent_id: String(r.agent_id), state: r.recording_status || "none", calls: 0, bytes: 0 };
      cur.calls += 1;
      cur.bytes += Number(r.recording_size) || 0;
      map.set(k, cur);
    }
    rows = Array.from(map.values());
  }

  const totals = { calls: 0, uploaded: 0, pending: 0, failed: 0, not_found: 0, blocked_quota: 0, none: 0, bytes: 0 };
  const perAgent = new Map();
  for (const r of rows) {
    totals.calls += r.calls;
    if (r.state in totals) totals[r.state] += r.calls;
    if (r.state === "uploaded") totals.bytes += r.bytes;
    const a = perAgent.get(r.agent_id) || { agent_id: r.agent_id, calls: 0, uploaded: 0, pending: 0, failed: 0, not_found: 0, blocked_quota: 0, none: 0 };
    a.calls += r.calls;
    if (r.state in a) a[r.state] += r.calls;
    perAgent.set(r.agent_id, a);
  }
  // Names for the agent rows.
  const ids = Array.from(perAgent.keys());
  if (ids.length) {
    const { data: profs } = await supabase.from("profiles").select("*").in("id", ids);
    for (const p of profs || []) {
      const a = perAgent.get(String(p.id));
      if (a) a.name = p.full_name || p.name || p.email || "";
    }
  }
  return { totals, per_agent: Array.from(perAgent.values()) };
}

// ---------------------------------------------------------------------------------------------
// App -> server.
//   (default / "register")  save the call and, if there is a recording, return a one-time upload URL
//   "confirm"               the file was uploaded
//   "status"                the app could not upload / find the recording (failed | not_found)
// ---------------------------------------------------------------------------------------------
export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    if (!supabase) return NextResponse.json({ error: "Server not configured." }, { status: 500 });
    const a = await authed(req, supabase);
    if (a.res) return a.res;
    const { user, profile } = a;
    const body = await req.json().catch(() => ({}));
    const storage = recordingStorage(supabase);

    if (body.action === "confirm") {
      const { data: row } = await supabase
        .from("device_calls").select("id,agent_id,recording_path").eq("id", String(body.id || "")).maybeSingle();
      if (!row || row.agent_id !== user.id || !row.recording_path) {
        return NextResponse.json({ error: "Not found." }, { status: 404 });
      }
      if (!(await storage.exists(row.recording_path))) {
        return NextResponse.json({ error: "Upload not found." }, { status: 409 });
      }
      await supabase
        .from("device_calls")
        .update({ recording_status: "uploaded", recording_error: null, last_sync_at: new Date().toISOString() })
        .eq("id", row.id);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "status") {
      const state = String(body.state || "");
      const deviceCallId = String(body.device_call_id || "").trim();
      if (!FAIL_STATES.has(state) || !deviceCallId) {
        return NextResponse.json({ error: "state (failed | not_found) and device_call_id are required." }, { status: 400 });
      }
      const { data: row } = await supabase
        .from("device_calls").select("id,recording_status,recording_attempts")
        .eq("agent_id", user.id).eq("device_call_id", deviceCallId).maybeSingle();
      if (!row) return NextResponse.json({ error: "Call not registered yet." }, { status: 404 });
      if (row.recording_status !== "uploaded") {
        await supabase
          .from("device_calls")
          .update({
            recording_status: state,
            recording_error: String(body.error || "").slice(0, 300) || null,
            recording_attempts: (row.recording_attempts || 0) + 1,
            last_sync_at: new Date().toISOString(),
          })
          .eq("id", row.id);
      }
      return NextResponse.json({ ok: true });
    }

    // ---- register ----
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
    const tenantId = profile.tenant_id ? String(profile.tenant_id) : null;
    const hasRecording = body.has_recording === true;

    // Optional: the agent picked the exact lead (incoming-call picker). It must be a lead they may see.
    let leadId = null;
    let projectId = null;
    if (body.lead_id) {
      const scope = await resolveLeadScope(supabase, user.id, profile.role, tenantId);
      let lq = supabase.from("leads").select("id,project_id").eq("id", String(body.lead_id));
      if (tenantId) lq = lq.eq("tenant_id", tenantId);
      const { data: lead } = await applyLeadScope(lq, scope).maybeSingle();
      if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
      leadId = String(lead.id);
      projectId = lead.project_id ? String(lead.project_id) : null;
    }

    // Decide what happens to the audio.
    let state = null;       // status to store when no upload will happen
    let stateError = null;
    let wantsUpload = false;
    if (hasRecording) {
      if (!mime.startsWith("audio/") || !AUDIO_EXT[mime]) {
        state = "failed"; stateError = "Unsupported audio type.";
      } else if (size <= 0) {
        state = "failed"; stateError = "Recording file is empty.";
      } else if (size > MAX_RECORDING_BYTES) {
        state = "failed"; stateError = `Recording is larger than ${mbText(MAX_RECORDING_BYTES)}.`;
      } else wantsUpload = true;
    } else if (duration > 0 && body.recording_state === "not_found") {
      state = "not_found";
    }

    const { data: existing } = await supabase
      .from("device_calls").select("id,recording_status,recording_attempts")
      .eq("agent_id", user.id).eq("device_call_id", deviceCallId).maybeSingle();

    let rowId = existing?.id;
    if (!rowId) {
      const { data: created, error } = await supabase
        .from("device_calls")
        .insert({
          tenant_id: tenantId, agent_id: user.id, device_call_id: deviceCallId,
          phone: digits, direction, started_at: startedAt, duration_seconds: duration,
          device_info: body.device_info && typeof body.device_info === "object" ? body.device_info : {},
          ...(leadId ? { lead_id: leadId, project_id: projectId } : {}),
        })
        .select("id").single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      rowId = created.id;
    } else if (leadId) {
      await supabase.from("device_calls").update({ lead_id: leadId, project_id: projectId }).eq("id", rowId);
    }

    if (existing?.recording_status === "uploaded") {
      return NextResponse.json({ ok: true, id: rowId, upload: null });
    }

    if (!wantsUpload) {
      if (state) {
        await supabase
          .from("device_calls")
          .update({ recording_status: state, recording_error: stateError, last_sync_at: new Date().toISOString() })
          .eq("id", rowId);
      }
      return NextResponse.json({ ok: true, id: rowId, upload: null, ...(state === "failed" ? { rejected: stateError } : {}) });
    }

    // Storage allowance (always measured, only refused when RECORDING_QUOTA_ENFORCE=true).
    const info = await storageInfo(supabase, tenantId);
    if (ENFORCE_QUOTA && info.used_bytes + size > info.quota_bytes) {
      await supabase
        .from("device_calls")
        .update({ recording_status: "blocked_quota", recording_error: "Company storage is full.", last_sync_at: new Date().toISOString() })
        .eq("id", rowId);
      return NextResponse.json({ ok: true, id: rowId, upload: null, blocked: "quota", storage: info });
    }

    const ext = AUDIO_EXT[mime] || "bin";
    const safeId = deviceCallId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const path = `${tenantId || "none"}/${user.id}/${safeId}.${ext}`;
    const signed = await storage.createUploadUrl(path);
    if (signed.error) return NextResponse.json({ error: signed.error }, { status: 500 });

    await supabase
      .from("device_calls")
      .update({
        recording_path: path, recording_mime: mime, recording_size: size, recording_status: "pending",
        recording_error: null, recording_attempts: (existing?.recording_attempts || 0) + 1,
        last_sync_at: new Date().toISOString(),
      })
      .eq("id", rowId);

    return NextResponse.json({ ok: true, id: rowId, upload: { url: signed.url, content_type: mime }, storage: info });
  } catch (err) {
    return NextResponse.json({ error: err?.message || "Sync failed." }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------------------------
// CRM web -> server.
//   default            list synced calls (with playable recording links); filters: lead_id, call_log_id, state
//   ?summary=1         counts per sync state (+ per agent for non-agents) and the company's storage usage
// ---------------------------------------------------------------------------------------------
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
    const ownOnly = OWN_ONLY_ROLES.has(r);
    // Agents see only their own recordings; supervisors / team leaders only their reporting team
    // (themselves + everyone below them); admins see the whole company.
    let agentIds = null;
    if (ownOnly) agentIds = [user.id];
    else if (MANAGER_ROLES.has(r)) agentIds = [user.id, ...(await teamUserIds(supabase, user.id, tenantId))];

    if (sp.get("summary") === "1") {
      const [sum, storageUse] = await Promise.all([
        summarize(supabase, tenantId, agentIds),
        storageInfo(supabase, tenantId),
      ]);
      return NextResponse.json({ ok: true, ...sum, storage: storageUse });
    }

    await linkRecent(supabase, tenantId);

    let q = supabase.from("device_calls").select("*").order("started_at", { ascending: false }).limit(200);
    if (tenantId) q = q.eq("tenant_id", String(tenantId));
    if (agentIds) q = q.in("agent_id", agentIds);
    if (sp.get("lead_id")) q = q.eq("lead_id", String(sp.get("lead_id")));
    if (sp.get("call_log_id")) q = q.eq("call_log_id", String(sp.get("call_log_id")));
    if (sp.get("state")) q = q.eq("recording_status", String(sp.get("state")));
    const { data, error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const urls = await recordingStorage(supabase).createPlaybackUrls(
      (data || []).filter((d) => d.recording_status === "uploaded" && d.recording_path).map((d) => d.recording_path)
    );
    const calls = (data || []).map((d) => {
      const { recording_path, device_info, ...safe } = d;
      return {
        ...safe,
        recording_url: d.recording_status === "uploaded" && recording_path ? urls.get(recording_path) || null : null,
      };
    });
    return NextResponse.json({ ok: true, calls });
  } catch (err) {
    return NextResponse.json({ error: err?.message || "Failed to load calls." }, { status: 500 });
  }
}
