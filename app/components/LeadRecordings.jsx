"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { safeJsonFetch } from "@/lib/crmHelpers";

function fmtDur(sec) {
  const s = Math.max(0, Number(sec) || 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// Shows call recordings synced from the Android app for one lead, with a play button.
export default function LeadRecordings({ leadId }) {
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
  const withAudio = calls.filter((c) => c.recording_url);

  return (
    <div className="fux-r-stack">
      <div className="fux-r-head">
        <strong className="fux-r-title">🎙 Call recordings</strong>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="fux-btn-refresh"
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {error && <div className="fux-r-error">{error}</div>}

      {!error && withAudio.length === 0 && !loading && (
        <div className="fux-r-empty">
          No recordings yet. Recordings appear here after a call made from the Android app is synced
          and the call is saved.
        </div>
      )}

      {withAudio.map((c) => (
        <div key={c.id} className="fux-r-item">
          <div className="fux-r-meta">
            <span>{c.started_at ? new Date(c.started_at).toLocaleString() : ""}</span>
            <span>{c.direction || "outgoing"}</span>
            <span>{fmtDur(c.duration_seconds)}</span>
          </div>
          <audio controls preload="none" src={c.recording_url} className="fux-r-audio" />
        </div>
      ))}
    </div>
  );
}
