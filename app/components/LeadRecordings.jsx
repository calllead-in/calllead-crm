"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { safeJsonFetch } from "@/lib/crmHelpers";

function fmtDur(sec) {
  const s = Math.max(0, Number(sec) || 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// What the agent / manager sees for each synced call.
const STATUS = {
  uploaded: { label: "Recording synced", cls: "fux-r-badge--ok" },
  pending: { label: "Uploading...", cls: "fux-r-badge--wait" },
  failed: { label: "Upload failed", cls: "fux-r-badge--bad" },
  not_found: { label: "Recording not found", cls: "fux-r-badge--warn" },
  blocked_quota: { label: "Storage full", cls: "fux-r-badge--bad" },
};

function statusOf(call) {
  if (call.recording_url) return STATUS.uploaded;
  return STATUS[call.recording_status] || { label: "No recording", cls: "" };
}

// Shows calls synced from the Android app for one lead, with a play button when the recording is uploaded.
function LeadRecordings({ leadId }) {
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!leadId) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (!token) throw new Error("Please sign in again.");
      const res = await safeJsonFetch(
        `/api/mobile/call-sync?lead_id=${encodeURIComponent(leadId)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) throw new Error(res.data?.error || "Could not load recordings.");
      setCalls(Array.isArray(res.data?.calls) ? res.data.calls : []);
    } catch (e) {
      setError(e?.message || "Could not load recordings.");
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    setCalls([]);
    load();
  }, [load]);

  if (!leadId) return null;
  const synced = calls.filter((c) => c.recording_url).length;
  const needsAttention = calls.filter((c) => ["failed", "not_found", "blocked_quota"].includes(c.recording_status)).length;

  return (
    <div className="fux-r-stack">
      <div className="fux-r-head">
        <strong className="fux-r-title">🎙 Call recordings</strong>
        <button type="button" onClick={load} disabled={loading} className="fux-btn-refresh">
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {error && <div className="fux-r-error" role="alert">{error}</div>}

      {loading && calls.length === 0 && <div className="fux-r-skel" aria-hidden="true" />}

      {!error && !loading && calls.length === 0 && (
        <div className="fux-r-empty">
          No calls synced yet. Calls made from the Android app appear here after they sync, and recordings
          appear once the phone&apos;s call recording has been uploaded.
        </div>
      )}

      {calls.length > 0 && (
        <div className="fux-r-summary">
          {calls.length} call{calls.length === 1 ? "" : "s"} · {synced} recording{synced === 1 ? "" : "s"} synced
          {needsAttention > 0 ? ` · ${needsAttention} need${needsAttention === 1 ? "s" : ""} attention` : ""}
        </div>
      )}

      {calls.map((c) => {
        const st = statusOf(c);
        return (
          <div key={c.id} className="fux-r-item">
            <div className="fux-r-top">
              <span className="fux-r-meta">
                <span>{c.started_at ? new Date(c.started_at).toLocaleString() : ""}</span>
                <span>{c.direction || "outgoing"}</span>
                <span>{fmtDur(c.duration_seconds)}</span>
              </span>
              <span className={`fux-r-badge ${st.cls}`}>{st.label}</span>
            </div>
            {c.recording_url && (
              <audio controls preload="none" src={c.recording_url} className="fux-r-audio" />
            )}
            {!c.recording_url && ["failed", "blocked_quota"].includes(c.recording_status) && (
              <div className="fux-r-note">
                {c.recording_error ? `${c.recording_error} ` : ""}
                The agent can retry from the Recordings Sync screen in the Android app.
              </div>
            )}
            {!c.recording_url && c.recording_status === "not_found" && (
              <div className="fux-r-note">
                The phone did not save a recording for this call. Check that automatic call recording is on in the phone&apos;s Phone app.
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default memo(LeadRecordings);
