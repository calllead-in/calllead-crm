"use client";
import { useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";


// Small counts report: SMS / WhatsApp / Email sends in the selected report range.
export default function ChannelSendsReport({ session, rangeStart, rangeEnd, userById = {} }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const fromIso = rangeStart ? new Date(rangeStart).toISOString() : "";
  const toIso = rangeEnd ? new Date(rangeEnd).toISOString() : "";

  useEffect(() => {
    if (!session?.access_token) return;
    let off = false;
    (async () => {
      const qs = new URLSearchParams();
      if (fromIso) qs.set("from", fromIso);
      if (toIso) qs.set("to", toIso);
      const res = await safeJsonFetch(`/api/channel-sends?${qs}`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${session.access_token}` },
      }).catch(() => null);
      if (off) return;
      if (!res?.ok) return setErr(res?.data?.error || "Failed to load send counts.");
      setErr("");
      setData(res.data);
    })();
    return () => { off = true; };
  }, [session?.access_token, fromIso, toIso]);

  const t = data?.totals || {};
  const rows = (data?.by_user || []).slice().sort((a, b) => b.total - a.total);
  return (
    <div>
      <h3 className="rpt-heading-5">💬 SMS / WhatsApp / Email Sends</h3>
      <p className="rpt-text-19">
        Counts of times an agent opened SMS, WhatsApp or Email to a prospect, in the selected report date range.
      </p>
      {err && <div className="rpt-text-20">{err}</div>}
      <div className="rpt-row-12">
        {[["SMS", t.sms], ["WhatsApp", t.whatsapp], ["Email", t.email], ["Total", t.total]].map(([l, v]) => (
          <div key={l} className="rpt-card-8">
            <div className="rpt-text-21">{l}</div>
            <div className="rpt-div">{v ?? 0}</div>
          </div>
        ))}
      </div>
      <div className="rpt-scroll">
        <table className="rpt-table-3">
          <thead>
            <tr><th className="rpt-cell-head">User</th><th className="rpt-cell-head">Role</th><th className="rpt-cell-head">SMS</th><th className="rpt-cell-head">WhatsApp</th><th className="rpt-cell-head">Email</th><th className="rpt-cell-head">Total</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td className="rpt-cell" colSpan={6}>No sends recorded in this range.</td></tr>}
            {rows.map((r) => {
              const u = userById[r.user_id];
              return (
                <tr key={r.user_id}>
                  <td className="rpt-cell">{u?.full_name || u?.email || r.user_id}</td>
                  <td className="rpt-cell">{u?.role || "-"}</td>
                  <td className="rpt-cell">{r.sms}</td><td className="rpt-cell">{r.whatsapp}</td><td className="rpt-cell">{r.email}</td>
                  <td className="rpt-cell rpt-strong">{r.total}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
