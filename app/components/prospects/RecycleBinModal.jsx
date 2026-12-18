"use client";

import { useCallback, useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";

// Admin-only list of deleted prospects with Restore. Backed by /api/leads/restore.
export default function RecycleBinModal({ token, tenantId, onClose, onRestored }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const size = 25;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  const load = useCallback(async (keepMsg) => {
    setBusy(true);
    const p = new URLSearchParams({ page: String(page), pageSize: String(size) });
    if (q.trim()) p.set("q", q.trim());
    if (tenantId) p.set("tenant_id", tenantId);
    const r = await safeJsonFetch(`/api/leads/restore?${p}`, { headers });
    setBusy(false);
    if (!r.ok) return setMsg(r.data?.error || r.error || "Could not load the Recycle Bin.");
    if (!keepMsg) setMsg("");
    setItems(r.data.items || []);
    setTotal(r.data.total || 0);
    setPicked([]);
  }, [page, q, tenantId, token]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const hdr = () => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });

  async function restore(ids) {
    if (!ids.length) return;
    setBusy(true);
    const r = await safeJsonFetch("/api/leads/restore", { method: "POST", headers, body: JSON.stringify({ ids }) });
    setBusy(false);
    if (!r.ok) return setMsg(r.data?.error || r.error || "Restore failed.");
    const d = r.data;
    setMsg(
      `Restored ${d.restored}.` +
        (d.skipped?.length ? ` Skipped ${d.skipped.length}: ${d.skipped[0].reason}` : "") +
        (d.history_failed ? ` ${d.history_failed} call/follow-up record(s) could not be restored (${d.history_error || "unknown"}).` : "")
    );
    if (d.restored) onRestored?.();
    load(true);
  }

  async function purge(body, confirmText) {
    const typed = window.prompt(`${confirmText}\n\nThis cannot be undone. Type DELETE to confirm.`);
    if (typed !== "DELETE") return;
    setBusy(true);
    const r = await safeJsonFetch("/api/leads/restore", {
      method: "DELETE", headers: hdr(), body: JSON.stringify({ ...body, ...(tenantId ? { tenant_id: tenantId } : {}) }),
    });
    setBusy(false);
    if (!r.ok) return setMsg(r.data?.error || r.error || "Permanent delete failed.");
    setMsg(`Permanently deleted ${r.data.purged} prospect(s).`);
    load(true);
  }

  const allOnPage = items.length > 0 && picked.length === items.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const fmt = (v) => (v ? new Date(v).toLocaleString() : "");

  return (
    <div role="dialog" aria-modal="true" onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", zIndex: 1000, display: "grid", placeItems: "center", padding: 12 }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ background: "#fff", borderRadius: 12, width: "min(860px,100%)", maxHeight: "90vh", display: "flex", flexDirection: "column", padding: 16, gap: 10 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <h3 style={{ margin: 0, flex: 1 }}>Recycle Bin <span style={{ fontWeight: 400, fontSize: 13 }}>({total} deleted)</span></h3>
          <input placeholder="Search name or phone" value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            style={{ padding: "6px 10px", border: "1px solid #cbd5e1", borderRadius: 8 }} />
          <button type="button" className="cp-btn" onClick={onClose}>Close</button>
        </div>
        {msg && <div style={{ fontSize: 13, background: "#f1f5f9", padding: "6px 10px", borderRadius: 8 }}>{msg}</div>}
        <div style={{ overflow: "auto", border: "1px solid #e2e8f0", borderRadius: 8 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", background: "#f8fafc" }}>
                <th style={{ padding: 8, width: 30 }}>
                  <input type="checkbox" checked={allOnPage} onChange={(e) => setPicked(e.target.checked ? items.map((i) => i.id) : [])} />
                </th>
                <th style={{ padding: 8 }}>Customer</th><th style={{ padding: 8 }}>Phone</th>
                <th style={{ padding: 8 }}>Deleted by</th><th style={{ padding: 8 }}>Deleted at</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: 8 }}>
                    <input type="checkbox" checked={picked.includes(i.id)}
                      onChange={(e) => setPicked((p) => (e.target.checked ? [...p, i.id] : p.filter((x) => x !== i.id)))} />
                  </td>
                  <td style={{ padding: 8 }}>{i.lead_name || "-"}</td>
                  <td style={{ padding: 8 }}>{i.phone || "-"}</td>
                  <td style={{ padding: 8 }}>{i.deleted_by_name || "-"}</td>
                  <td style={{ padding: 8 }}>{fmt(i.deleted_at)}</td>
                </tr>
              ))}
              {!items.length && <tr><td colSpan={5} style={{ padding: 16, textAlign: "center", color: "#64748b" }}>{busy ? "Loading..." : "The Recycle Bin is empty."}</td></tr>}
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="cp-btn" disabled={busy || !picked.length} onClick={() => restore(picked)}>
            Restore selected ({picked.length})
          </button>
          <button type="button" className="cp-btn" disabled={busy || !picked.length}
            style={{ color: "#b91c1c", borderColor: "#fecaca" }}
            onClick={() => purge({ ids: picked }, `Permanently delete ${picked.length} selected prospect(s)?`)}>
            Delete permanently ({picked.length})
          </button>
          <button type="button" className="cp-btn" disabled={busy || !total}
            style={{ color: "#b91c1c", borderColor: "#fecaca" }}
            onClick={() => purge({ all: true }, `Empty the whole Recycle Bin (${total} prospect(s))?`)}>
            Empty bin
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" className="cp-btn" disabled={page <= 1 || busy} onClick={() => setPage((p) => p - 1)}>← Prev</button>
          <span style={{ fontSize: 13 }}>Page {page} of {pages}</span>
          <button type="button" className="cp-btn" disabled={page >= pages || busy} onClick={() => setPage((p) => p + 1)}>Next →</button>
        </div>
      </div>
    </div>
  );
}
