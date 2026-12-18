"use client";

import { useRef, useState } from "react";
import { exportCallCsv } from "@/lib/callCsv";

// "Download Call CSV": one row per call (a customer called 4 times = 4 rows), only for customers that were called.
export default function CampaignDownloadButton({ session, campaign, callFields = [], selectedTenantScope = "", isSuperAdmin = false, onNotify }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [state, setState] = useState(null); // { done, total }
  const cancelRef = useRef(false);

  async function run() {
    if (!session?.access_token || !campaign?.id) return;
    cancelRef.current = false;
    setState({ done: 0, total: 0 });
    try {
      const r = await exportCallCsv({
        token: session.access_token,
        projectId: campaign.id,
        tenantId: isSuperAdmin ? selectedTenantScope || "" : "",
        from: from ? new Date(`${from}T00:00:00`).toISOString() : "",
        to: to ? new Date(`${to}T23:59:59.999`).toISOString() : "",
        callFields,
        campaignName: campaign.name || "campaign",
        cancelRef,
        onProgress: (done, total) => setState({ done, total }),
      });
      if (r.ok) {
        setOpen(false);
        onNotify?.(`Downloaded ${r.count} call(s) of ${r.customers} customer(s) from "${campaign.name}".`);
      } else {
        onNotify?.(r.cancelled ? `Download cancelled.` : `Download failed: ${r.error}`);
      }
    } catch (e) {
      onNotify?.(`Download failed: ${e?.message || "network error"}`);
    } finally {
      setState(null);
    }
  }

  if (state) {
    return (
      <span style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 13 }}>
        Preparing call CSV… {state.done}{state.total ? ` / ${state.total}` : ""}
        <button type="button" className="cp-btn" onClick={() => { cancelRef.current = true; }}>Cancel</button>
      </span>
    );
  }
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <button type="button" className="cp-btn" onClick={() => setOpen((v) => !v)} title="Every call made in this campaign, one row per call">
        Download Call CSV
      </button>
      {open && (
        <div style={{ position: "absolute", right: 0, top: "110%", zIndex: 20, background: "#fff", border: "1px solid #cbd5e1", borderRadius: 10, padding: 12, width: 260, boxShadow: "0 8px 24px rgba(15,23,42,.15)", display: "grid", gap: 8, fontSize: 13 }}>
          <strong>All calls in this campaign</strong>
          <span style={{ color: "#64748b" }}>One row per call, with agent, disposition and prospect details. Leave dates empty for everything.</span>
          <label>From date <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: "100%" }} /></label>
          <label>To date <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: "100%" }} /></label>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="cp-btn" onClick={run}>Download</button>
            <button type="button" className="cp-btn" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </span>
  );
}
