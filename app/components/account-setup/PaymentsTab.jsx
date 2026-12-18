"use client";

import { useMemo, useState } from "react";
import RecordsToolbar from "@/app/components/billing/RecordsToolbar";
import { resolveTenantNameFromRecord } from "@/app/components/account-setup/LicenseHistoryTab";
import { DEFAULT_DATE_FILTER, matchesDateFilter, dateFilterLabel, downloadRecords, sanitizeFolderName } from "@/lib/billingRecords";
import { buildReceiptPdfBytes, triggerPdfDownload } from "@/lib/pdfReceipt";

function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}

export default function PaymentsTab({
  transactions = [],
  tenants = [],
  company = {},
  canApprove = false,
  onApprove,
  onReject,
  onNotify,
}) {
  const [dateFilter, setDateFilter] = useState(DEFAULT_DATE_FILTER);
  const [statusFilter, setStatusFilter] = useState("all");
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");

  const filtered = useMemo(() => {
    return (Array.isArray(transactions) ? transactions : []).filter((tx) => {
      if (statusFilter !== "all" && String(tx.status || "").toLowerCase() !== statusFilter) return false;
      const txDate = tx.transaction_date || tx.paid_at || tx.created_at;
      return matchesDateFilter(txDate, dateFilter);
    });
  }, [transactions, statusFilter, dateFilter]);

  const rowKey = (tx) => String(tx.id);

  async function runDownload(list, label = "") {
    setBusy(true);
    setProgress("Preparing…");
    try {
      const enriched = list.map((tx) => ({
        ...tx,
        tenant_name: resolveTenantNameFromRecord(tx, tenants),
      }));
      const r = await downloadRecords({
        kind: "payments",
        items: enriched,
        tenants,
        company,
        filterLabel: label,
        onProgress: (d, n) => setProgress(`Preparing ${d} / ${n}…`),
      });
      onNotify?.(
        r.ok
          ? `Downloaded ${r.count} payment record(s)${r.failed ? ` (${r.failed} file(s) failed, see _notes.txt)` : ""}.`
          : r.error
      );
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  function handleDownloadPdfReceipt(tx) {
    const tenantName = resolveTenantNameFromRecord(tx, tenants);
    const meta = tx.metadata || {};
    const receiptNo = tx.receipt_number || tx.tracking_id || tx.gateway_order_id || tx.id || "RCPT";
    const pdfBytes = buildReceiptPdfBytes({
      company,
      receiptNumber: receiptNo,
      tenantName,
      transactionDate: formatDateTime(tx.transaction_date || tx.paid_at || tx.created_at),
      paymentMethod: meta.payment_method || tx.gateway || "",
      reference: tx.gateway_payment_id || meta.reference_note || "",
      seats: tx.seats_added || 0,
      months: meta.months || Math.max(1, Math.round((tx.duration_days || 30) / 30)),
      amountRupees: Number(tx.amount || 0) / 100,
      couponCode: meta.coupon_code || "",
      discountPercent: meta.discount_percent || 0,
      status: tx.status || "PAID",
      approvedBy: tx.approved_by_display || meta.approved_by_display || "",
    });
    triggerPdfDownload(`${sanitizeFolderName(tenantName)}_${sanitizeFolderName(receiptNo)}.pdf`, pdfBytes);
  }

  return (
    <div className="s8-card-17">
      <div className="s8-bar-4">
        <div>
          <h3 className="s8-heading-8">Transactions &amp; Verification Queue ({filtered.length})</h3>
          <p className="s8-text">Includes transaction date, tenant name, proof attachments, and direct PDF receipts.</p>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="s8-control-21">
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <RecordsToolbar
        filter={dateFilter}
        onFilter={setDateFilter}
        selectedCount={picked.length}
        totalCount={filtered.length}
        busy={busy}
        progress={progress}
        downloadLabel="Download ZIP"
        onDownload={() =>
          runDownload(
            picked.length ? filtered.filter((t) => picked.includes(rowKey(t))) : filtered,
            picked.length ? "selected" : `${statusFilter}_${dateFilterLabel(dateFilter)}`
          )
        }
      />

      <div className="s8-scroll">
        <table className="s8-table-2">
          <thead>
            <tr className="s8-thead-2">
              <th className="s8-cell-7">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && picked.length === filtered.length}
                  onChange={(e) => setPicked(e.target.checked ? filtered.map(rowKey) : [])}
                />
              </th>
              <th className="s8-cell-7">Tenant</th>
              <th className="s8-cell-7">Transaction Date</th>
              <th className="s8-cell-7">Receipt / UTR</th>
              <th className="s8-cell-7">Seats / Months</th>
              <th className="s8-cell-7">Amount</th>
              <th className="s8-cell-7">Attachment</th>
              <th className="s8-cell-7">Status</th>
              <th className="s8-cell-7">Receipt &amp; Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="s8-cell-8">No transactions match your filter.</td>
              </tr>
            ) : (
              filtered.map((tx) => {
                const tenantName = resolveTenantNameFromRecord(tx, tenants);
                const meta = tx.metadata || {};
                const isPaid = String(tx.status || "").toLowerCase() === "paid";
                const isPending = String(tx.status || "").toLowerCase() === "pending";
                return (
                  <tr key={tx.id} className="s8-thead-5">
                    <td className="s8-cell-7">
                      <input
                        type="checkbox"
                        checked={picked.includes(rowKey(tx))}
                        onChange={(e) =>
                          setPicked((p) => (e.target.checked ? [...p, rowKey(tx)] : p.filter((x) => x !== rowKey(tx))))
                        }
                      />
                    </td>
                    <td className="s8-cell-15">{tenantName}</td>
                    <td className="s8-cell-11">{formatDateTime(tx.transaction_date || tx.paid_at || tx.created_at)}</td>
                    <td className="s8-cell-11">
                      <div>{tx.receipt_number || tx.tracking_id || tx.id}</div>
                      {tx.gateway_payment_id && <div>UTR: {tx.gateway_payment_id}</div>}
                    </td>
                    <td className="s8-cell-11">
                      {tx.seats_added || 0} seats / {meta.months || Math.max(1, Math.round((tx.duration_days || 30) / 30))}m
                    </td>
                    <td className="s8-cell-15">INR {(Number(tx.amount || 0) / 100).toFixed(2)}</td>
                    <td className="s8-cell-11">
                      {tx.proof_url ? (
                        <a href={tx.proof_url} target="_blank" rel="noreferrer" className="s8-text-42">
                          {tx.proof_name || "View Proof"}
                        </a>
                      ) : (
                        tx.proof_name || "No attachment"
                      )}
                    </td>
                    <td className="s8-cell-7">{tx.status}</td>
                    <td className="s8-cell-7">
                      <div className="s8-row-16">
                        {isPaid && (
                          <button type="button" onClick={() => handleDownloadPdfReceipt(tx)} className="s8-btn-40">
                            Receipt PDF
                          </button>
                        )}
                        {canApprove && isPending && (
                          <>
                            <button type="button" onClick={() => onApprove?.(tx)} className="s8-btn-40">
                              Approve
                            </button>
                            <button type="button" onClick={() => onReject?.(tx)} className="s8-btn-41">
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
