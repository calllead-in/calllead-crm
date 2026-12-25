"use client";

import { useCallback, useEffect, useState } from "react";
import { useDebounced } from "@/lib/useDebounced";
import { safeJsonFetch } from "@/lib/crmHelpers";

// Admin-only list of deleted prospects with Restore. Backed by /api/leads/restore.
export default function RecycleBinModal({ token, tenantId, onClose, onRestored }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const search = useDebounced(q); // one request per pause, not per key
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState(null); // { body, text }
  const [typed, setTyped] = useState("");
  const size = 25;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  const load = useCallback(async (keepMsg) => {
    setBusy(true);
    const p = new URLSearchParams({ page: String(page), pageSize: String(size) });
    if (search.trim()) p.set("q", search.trim());
    if (tenantId) p.set("tenant_id", tenantId);
    const r = await safeJsonFetch(`/api/leads/restore?${p}`, { headers });
    setBusy(false);
    if (!r.ok) return setMsg(r.data?.error || r.error || "Could not load the Recycle Bin.");
    if (!keepMsg) setMsg("");
    setItems(r.data.items || []);
    setTotal(r.data.total || 0);
    setPicked([]);
  }, [page, search, tenantId, token]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const hdr = () => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });

  async function restore(ids) {
    if (!ids.length) return;
    setBusy(true);
    try {
      const r = await safeJsonFetch("/api/leads/restore", { method: "POST", headers: hdr(), body: JSON.stringify({ ids }) });
      if (!r.ok) return setMsg(r.data?.error || "Restore failed (" + r.status + ").");
      const d = r.data;
      setMsg(
        `Restored ${d.restored}.` +
          (d.skipped?.length ? ` Skipped ${d.skipped.length}: ${d.skipped[0].reason}` : "") +
          (d.history_failed ? ` ${d.history_failed} call/follow-up record(s) could not be restored (${d.history_error || "unknown"}).` : "")
      );
      if (d.restored) onRestored?.();
      await load(true);
    } catch (e) {
      setMsg("Restore failed: " + (e?.message || "network error"));
    } finally {
      setBusy(false);
    }
  }

  function askPurge(body, text) {
    setTyped("");
    setConfirm({ body, text });
  }

  async function runPurge() {
    if (!confirm || typed.trim().toUpperCase() !== "DELETE") return;
    setBusy(true);
    try {
      const r = await safeJsonFetch("/api/leads/restore", {
        method: "DELETE",
        headers: hdr(),
        body: JSON.stringify({ ...confirm.body, ...(tenantId ? { tenant_id: tenantId } : {}) }),
      });
      if (!r.ok) return setMsg(r.data?.error || "Permanent delete failed (" + r.status + ").");
      setMsg(`Permanently deleted ${r.data.purged} prospect(s).`);
      setConfirm(null);
      await load(true);
    } catch (e) {
      setMsg("Permanent delete failed: " + (e?.message || "network error"));
    } finally {
      setBusy(false);
    }
  }

  const allOnPage = items.length > 0 && picked.length === items.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const fmt = (v) => (v ? new Date(v).toLocaleString() : "");

  return (
    <div className="cl-pop-back ix-130" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="cl-pop ix-131" onClick={(e) => e.stopPropagation()}>
        <div className="ix-132">
          <h3 className="ix-133">Recycle Bin <span className="ix-134">({total} deleted)</span></h3>
          <input aria-label="Search name or phone" placeholder="Search name or phone" value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            className="ix-135" />
          <button type="button" className="cp-btn" onClick={onClose}>Close</button>
        </div>
        {confirm && (
          <div className="ix-136">
            <span className="ix-137">
              <strong>{confirm.text}</strong> This cannot be undone. Type <strong>DELETE</strong> to confirm.
            </span>
            <input aria-label="Type DELETE to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="DELETE"
              className="ix-138" />
            <button type="button" className="cp-btn ix-112" disabled={busy || typed.trim().toUpperCase() !== "DELETE"} onClick={runPurge}>
              {busy ? "Deleting..." : "Confirm delete"}
            </button>
            <button type="button" className="cp-btn" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        )}
        {msg && <div className="ix-139">{msg}</div>}
        <div className="ix-140">
          <table className="ix-84">
            <thead>
              <tr className="ix-141">
                <th className="ix-142">
                  <input aria-label="Select all on this page" type="checkbox" checked={allOnPage} onChange={(e) => setPicked(e.target.checked ? items.map((i) => i.id) : [])} />
                </th>
                <th className="ix-143">Customer</th><th className="ix-143">Phone</th>
                <th className="ix-143">Deleted by</th><th className="ix-143">Deleted at</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id} className="ix-86">
                  <td className="ix-143">
                    <input aria-label={`Select ${i.lead_name || i.phone || "lead"}`} type="checkbox" checked={picked.includes(i.id)}
                      onChange={(e) => setPicked((p) => (e.target.checked ? [...p, i.id] : p.filter((x) => x !== i.id)))} />
                  </td>
                  <td className="ix-143">{i.lead_name || "-"}</td>
                  <td className="ix-143">{i.phone || "-"}</td>
                  <td className="ix-143">{i.deleted_by_name || "-"}</td>
                  <td className="ix-143">{fmt(i.deleted_at)}</td>
                </tr>
              ))}
              {!items.length && <tr><td colSpan={5} className="ix-144">{busy ? "Loading..." : "The Recycle Bin is empty."}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="ix-132">
          <button type="button" className="cp-btn" disabled={busy || !picked.length} onClick={() => restore(picked)}>
            Restore selected ({picked.length})
          </button>
          <button type="button" className="cp-btn ix-112" disabled={busy || !picked.length}
            onClick={() => askPurge({ ids: picked }, `Permanently delete ${picked.length} selected prospect(s)?`)}>
            Delete permanently ({picked.length})
          </button>
          <button type="button" className="cp-btn ix-112" disabled={busy || !total}
            onClick={() => askPurge({ all: true }, `Empty the whole Recycle Bin (${total} prospect(s))?`)}>
            Empty bin
          </button>
          <span className="ix-52" />
          <button type="button" className="cp-btn" disabled={page <= 1 || busy} onClick={() => setPage((p) => p - 1)}>← Prev</button>
          <span className="ix-116">Page {page} of {pages}</span>
          <button type="button" className="cp-btn" disabled={page >= pages || busy} onClick={() => setPage((p) => p + 1)}>Next →</button>
        </div>
      </div>
    </div>
  );
}
