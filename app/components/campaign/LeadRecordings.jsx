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
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <strong style={{ fontSize: 13, color: "#0f172a" }}>🎙 Call recordings</strong>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          style={{ fontSize: 11.5, padding: "3px 8px", borderRadius: 6, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {error && <div style={{ fontSize: 12, color: "#b91c1c" }}>{error}</div>}

      {!error && withAudio.length === 0 && !loading && (
        <div style={{ padding: "8px 12px", borderRadius: 7, background: "#f8fafc", border: "1px solid #e2e8f0", color: "#64748b", fontSize: 12 }}>
          No recordings yet. Recordings appear here after a call made from the Android app is synced
          and the call is saved.
        </div>
      )}

      {withAudio.map((c) => (
        <div key={c.id} style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #e2e8f0", background: "#fff", display: "grid", gap: 4 }}>
          <div style={{ fontSize: 12, color: "#334155", display: "flex", flexWrap: "wrap", gap: "2px 10px" }}>
            <span>{c.started_at ? new Date(c.started_at).toLocaleString() : ""}</span>
            <span>{c.direction || "outgoing"}</span>
            <span>{fmtDur(c.duration_seconds)}</span>
          </div>
          <audio controls preload="none" src={c.recording_url} style={{ width: "100%", maxWidth: 420 }} />
        </div>
      ))}
    </div>
  );
}
