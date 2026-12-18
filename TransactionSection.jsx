"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { DURATION_OPTIONS, computeLicenseQuote as computeQuote, formatINR } from "@/lib/pricing";
import RecordsToolbar from "@/app/components/billing/RecordsToolbar";
import RecordsDeletePanel from "@/app/components/billing/RecordsDeletePanel";
import {
  DEFAULT_DATE_FILTER, matchesDateFilter, dateFilterLabel, describeRecord, downloadRecords, downloadReceiptPdf, viewReceipt,
} from "@/lib/billingRecords";

function fmtDateTime(v) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
}

function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const APPROVER_ROLES = new Set(["super_admin", "billing", "billing_admin"]);

function getTrackingId(tx) {
  return (
    tx?.tracking_id ||
    tx?.receipt_number ||
    tx?.metadata?.receipt_number ||
    tx?.metadata?.invoice_number ||
    tx?.gateway_order_id ||
    tx?.id ||
    ""
  );
}

function getTenantLabel(tx, tenants = []) {
  const explicit = tx?.tenant_name || tx?.metadata?.tenant_name;
  if (explicit && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(explicit)) {
    return explicit;
  }
  const matchedTenant = (tenants || []).find(
    (t) => String(t.id) === String(tx?.tenant_id)
  );
  if (matchedTenant?.name) return matchedTenant.name;

  const idStr = String(tx?.tenant_id || explicit || "").trim().toLowerCase();
  if (idStr === "1d6f9b9e-5a55-4352-a8c2-f5b51c74827e") {
    return "Simple2call";
  }
  return explicit || (idStr ? `Tenant (${idStr.slice(0, 8)})` : "Unknown Tenant");
}

export default function TransactionSection({
  session,
  profile,
  tenants = [],
  isGlobalApprovalScope = false,
  scopedTenantId = "",
  canApprovePayments: canApproveProp = null,
  selectedTenantScope = "",
  licenseSummary = { total_seats: 0, used_seats: 0, available_seats: 0 },
  licenseHistory = [],
  onReloadWorkspace,
  onNotify,
}) {
  const [usersCount, setUsersCount] = useState("1");
  const [durationMonths, setDurationMonths] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState("bank_transfer");
  const [referenceNote, setReferenceNote] = useState("");
  const [panNumber, setPanNumber] = useState("");
  const [gstin, setGstin] = useState("");
  const [proofFile, setProofFile] = useState(null);
  const [uploadedProof, setUploadedProof] = useState(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  const [transactions, setTransactions] = useState([]);
  const [tenantFilter, setTenantFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState(DEFAULT_DATE_FILTER);
  const [pickedIds, setPickedIds] = useState([]);
  const [company, setCompany] = useState({});
  const [dlBusy, setDlBusy] = useState(false);
  const [dlProgress, setDlProgress] = useState("");

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionId, setActionId] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [activeInvoiceTx, setActiveInvoiceTx] = useState(null);
  const [dialog, setDialog] = useState(null); // { tx, action: "approve" | "reject" }
  const [startDate, setStartDate] = useState(todayYmd());
  const [rejectReason, setRejectReason] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [previewProofTx, setPreviewProofTx] = useState(null);

  const isSuperAdmin = profile?.role === "super_admin";
  const hasGlobalView = Boolean(
    isGlobalApprovalScope ||
      isSuperAdmin ||
      (["billing", "billing_admin"].includes(profile?.role) && !profile?.tenant_id)
  );
  const canApprove =
    typeof canApproveProp === "boolean"
      ? canApproveProp
      : APPROVER_ROLES.has(profile?.role);

  const hasZeroLicense = !hasGlobalView && Number(licenseSummary?.total_seats ?? 0) <= 0;

  useEffect(() => {
    if (hasZeroLicense && Number(usersCount) < 1) {
      setUsersCount("1");
    }
  }, [hasZeroLicense, usersCount]);

  const quote = useMemo(
    () => computeQuote(usersCount, durationMonths),
    [usersCount, durationMonths]
  );

  // Bank / UPI details and the QR come from the server after login (they are not in the page code).
  const [payInfo, setPayInfo] = useState(null);
  const [payInfoError, setPayInfoError] = useState("");
  const accessToken = session?.access_token || "";
  useEffect(() => {
    if (hasGlobalView || !accessToken) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const res = await safeJsonFetch(
        `/api/billing/pay-info?users=${quote.users}&months=${quote.months}`,
        { cache: "no-store", headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (cancelled) return;
      if (res.ok) {
        setPayInfo(res.data);
        setPayInfoError("");
      } else {
        setPayInfoError(res.data?.error || "Could not load payment details.");
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hasGlobalView, accessToken, quote.users, quote.months]);

  const tenantOptions = useMemo(() => {
    const map = new Map();
    for (const t of tenants || []) {
      if (t?.id) map.set(String(t.id), t.name || `Tenant (${String(t.id).slice(0, 8)})`);
    }
    for (const tx of transactions || []) {
      if (tx.tenant_id && !map.has(String(tx.tenant_id))) {
        map.set(String(tx.tenant_id), getTenantLabel(tx, tenants));
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [transactions, tenants]);

  const pendingTransactions = useMemo(
    () => (transactions || []).filter((t) => t.status === "pending"),
    [transactions]
  );

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (transactions || []).filter((tx) => {
      if (scopedTenantId && String(tx.tenant_id) !== String(scopedTenantId)) {
        return false;
      }
      if (
        hasGlobalView &&
        tenantFilter !== "all" &&
        String(tx.tenant_id) !== tenantFilter
      ) {
        return false;
      }
      if (statusFilter !== "all" && tx.status !== statusFilter) return false;
      if (!matchesDateFilter(tx.created_at, dateFilter)) return false;
      if (!q) return true;
      const trackingId = getTrackingId(tx);
      const haystack = [
        trackingId,
        tx.receipt_number,
        tx.metadata?.receipt_number,
        tx.metadata?.invoice_number,
        tx.gateway_order_id,
        tx.id,
        getTenantLabel(tx, tenants),
        tx.metadata?.reference_note,
        tx.gateway_payment_id,
        tx.pan_number,
        tx.gstin,
        tx.proof_name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [transactions, hasGlobalView, tenantFilter, statusFilter, searchQuery, dateFilter, tenants, scopedTenantId]);

  const canDownloadRecords = hasGlobalView && (canApprove || profile?.role === "super_admin");

  async function runDownload(list, label = "") {
    setDlBusy(true);
    setDlProgress("Preparing…");
    try {
      const r = await downloadRecords({
        kind: "payment",
        items: list,
        tenants,
        company,
        filterLabel: label,
        onProgress: (d, n) => setDlProgress(`Preparing ${d} / ${n}…`),
      });
      onNotify?.(
        r.ok
          ? `Downloaded ${r.count} payment record(s)${r.failed ? ` (${r.failed} attachment(s) could not be fetched, see notes.txt)` : ""}.`
          : r.error
      );
    } catch (e) {
      onNotify?.(`Download failed: ${e?.message || "error"}`);
    } finally {
      setDlBusy(false);
      setDlProgress("");
    }
  }

  const loadTransactions = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const qs = hasGlobalView ? "?scope=global" : "";
      const res = await safeJsonFetch(`/api/transactions${qs}`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) {
        setErrorMsg(res.data?.error || "Failed to load transactions.");
        return;
      }
      setTransactions(
        Array.isArray(res.data?.transactions) ? res.data.transactions : []
      );
      if (res.data?.company) setCompany(res.data.company);
      setPickedIds([]);
    } finally {
      setLoading(false);
    }
  }, [session?.access_token, hasGlobalView]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  async function handleProofFileChange(e) {
    const file = e.target.files?.[0] || null;
    setProofFile(file);
    setUploadedProof(null);
    setErrorMsg("");

    if (!file || !session?.access_token) return;

    setUploadingProof(true);
    try {
      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch("/api/transactions/proof", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body: fd,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errText =
          data?.error || `Proof upload failed (HTTP ${res.status}).`;
        setErrorMsg(errText);
        onNotify?.(errText);
        setProofFile(null);
        return;
      }

      setUploadedProof({
        proof_path: data.proof_path,
        proof_name: data.proof_name || file.name,
        proof_type: data.proof_type || file.type,
        proof_url: data.proof_url || "",
      });
      onNotify?.(`Uploaded proof "${data.proof_name || file.name}".`);
    } catch (err) {
      const errText = err?.message || "Proof upload failed.";
      setErrorMsg(errText);
      onNotify?.(errText);
      setProofFile(null);
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleSubmitRequest(e) {
    e.preventDefault();
    if (!session?.access_token) return;
    if (uploadingProof) {
      setErrorMsg("Please wait until the payment proof finishes uploading.");
      return;
    }

    setSubmitting(true);
    setErrorMsg("");

    try {
      const targetTenantId =
        hasGlobalView && tenantFilter !== "all"
          ? tenantFilter
          : hasGlobalView && selectedTenantScope
          ? selectedTenantScope
          : "";

      const res = await safeJsonFetch("/api/transactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          seats_added: quote.users,
          months: quote.months,
          duration_days: quote.durationDays,
          amount_rupees: quote.totalAmount,
          currency: "INR",
          payment_method: paymentMethod,
          reference_note: referenceNote.trim(),
          pan_number: panNumber.trim().toUpperCase(),
          gstin: gstin.trim().toUpperCase(),
          proof_path: uploadedProof?.proof_path || "",
          proof_name: uploadedProof?.proof_name || "",
          proof_type: uploadedProof?.proof_type || "",
          proof_url: uploadedProof?.proof_url || "",
          ...(targetTenantId ? { tenant_id: targetTenantId } : {}),
        }),
      });

      if (!res.ok) {
        const msg = res.data?.error || "Failed to submit payment request.";
        setErrorMsg(msg);
        onNotify?.(msg);
        return;
      }

      const createdId = getTrackingId(res.data?.transaction);
      setReferenceNote("");
      setProofFile(null);
      setUploadedProof(null);
      onNotify?.(
        `Payment submitted (${createdId || "ID pending"} · ${quote.users} users · ${
          quote.months
        } mo · ${formatINR(
          quote.totalAmount
        )}). Seats are NOT added yet — awaiting approval.`
      );
      await loadTransactions();
    } finally {
      setSubmitting(false);
    }
  }

  function openApprovalDialog(tx, action) {
    setDialog({ tx, action });
    setStartDate(todayYmd());
    setRejectReason("");
    setDialogError("");
  }

  async function confirmDialog() {
    if (!dialog) return;
    if (dialog.action === "reject" && rejectReason.trim().length < 3) {
      setDialogError("Please write the reason for declining this payment.");
      return;
    }
    if (dialog.action === "approve" && !startDate) {
      setDialogError("Please choose the date the licence should start.");
      return;
    }
    const { tx, action } = dialog;
    setDialog(null);
    await handleApprovalAction(
      tx.id,
      action,
      action === "approve" ? { start_date: startDate } : { reason: rejectReason.trim() }
    );
  }

  async function handleApprovalAction(txId, action, extra = {}) {
    if (!session?.access_token || !txId) return;
    if (!canApprove) {
      setErrorMsg("You do not have payment approval access.");
      return;
    }

    setActionId(txId);
    setErrorMsg("");

    try {
      const res = await safeJsonFetch("/api/transactions", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          transaction_id: txId,
          action,
          ...extra,
        }),
      });

      if (!res.ok) {
        const msg = res.data?.error || `Failed to ${action} payment.`;
        setErrorMsg(msg);
        onNotify?.(msg);
        return;
      }

      const updatedTx = res.data?.transaction;
      if (action === "approve" && updatedTx) {
        const trackingId = getTrackingId(updatedTx);
        setActiveInvoiceTx(updatedTx);
        setPreviewProofTx(null);
        onNotify?.(
          `Approved payment ${trackingId} for ${getTenantLabel(
            updatedTx,
            tenants
          )}! Added +${updatedTx.seats_added} user licenses & generated receipt.`
        );
      } else {
        onNotify?.(`Payment request ${action}ed.`);
      }

      await loadTransactions();
      await onReloadWorkspace?.();
    } finally {
      setActionId("");
    }
  }

  return (
    <section className="s8-section">
      {/* Zero License Notice for Tenant Admin */}
      {hasZeroLicense && (
        <div
          className="s8-bar-7"
        >
          <span>
            You currently have <strong>0 licenses</strong> (Tenant Admin access is free). Add at least <strong>1 license</strong> below and submit payment to unlock team users and workspace tabs.
          </span>
          <button
            type="button"
            onClick={() => setUsersCount("1")}
            className="s8-btn-24"
          >
            Select 1 License
          </button>
        </div>
      )}

      {/* Structured Pending Verification Panel for Super Admin & Global Billing */}
      {canApprove && pendingTransactions.length > 0 && (
        <div
          className="s8-card-21"
        >
          <strong className="s8-text-17">
            🔔 Pending Payment Verification ({pendingTransactions.length} awaiting
            approval) — review tenant, receipt/tracking ID, UTR, and attachment
            before adding licenses.
          </strong>

          <div className="s8-form-2">
            {pendingTransactions.map((pt) => {
              const proofUrl = pt.proof_url || pt.metadata?.proof_url || "";
              const proofName = pt.proof_name || pt.metadata?.proof_name || "";
              const trackingId = getTrackingId(pt);
              return (
                <div
                  key={pt.id}
                  className="s8-bar-8"
                >
                  <div className="s8-div-5">
                    <div>
                      <strong className="s8-text-18">
                        Tenant: {getTenantLabel(pt, tenants)}
                      </strong>{" "}
                      · ID: <code>{trackingId}</code> · +{pt.seats_added} users (
                      {pt.duration_days}d) ·{" "}
                      <strong>{formatINR(Number(pt.amount || 0) / 100)}</strong>
                    </div>
                    <div className="s8-text-19">
                      Requested: <strong>{fmtDateTime(pt.created_at)}</strong> · Mode: <code>{pt.gateway}</code> · UTR:{" "}
                      <code>
                        {pt.metadata?.reference_note || pt.gateway_payment_id || "—"}
                      </code>{" "}
                      · Attachment:{" "}
                      {proofName ? (
                        <strong>{proofName}</strong>
                      ) : (
                        <span>No file attached</span>
                      )}
                    </div>
                  </div>

                  <div className="s8-row-12">
                    {(proofUrl || proofName) && (
                      <button
                        type="button"
                        onClick={() => setPreviewProofTx(pt)}
                        className="s8-btn-25"
                      >
                        View Proof
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={actionId === pt.id}
                      onClick={() => openApprovalDialog(pt, "approve")}
                      className="s8-btn-26"
                    >
                      {actionId === pt.id ? "Approving..." : "Approve & Add Seats…"}
                    </button>
                    <button
                      type="button"
                      disabled={actionId === pt.id}
                      onClick={() => openApprovalDialog(pt, "reject")}
                      className="s8-btn-27"
                    >
                      Decline…
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Pay by UPI / QR or bank transfer. Details come from the server after login (not published on the website). */}
      {!hasGlobalView && (
        <div className="s8-grid-4">
          <div className="s8-card-22">
            <strong className="s8-text-20">📱 Pay by UPI / QR</strong>
            {payInfo?.upi ? (
              <>
                <div className="s8-text-21">
                  Amount for {quote.users} user(s) × {quote.months} month(s): <strong>{formatINR(quote.totalAmount)}</strong>
                </div>
                {payInfo.upi.qr_svg ? (
                  <img
                    alt={`UPI QR for ${formatINR(quote.totalAmount)}`}
                    width={200}
                    height={200}
                    style={{ background: "#fff", padding: 6, borderRadius: 8, border: "1px solid #e2e8f0" }}
                    src={`data:image/svg+xml;utf8,${encodeURIComponent(payInfo.upi.qr_svg)}`}
                  />
                ) : null}
                <div><strong>Payee Name:</strong> {payInfo.upi.payeeName}</div>
                <div><strong>UPI ID:</strong> <code>{payInfo.upi.upiId}</code></div>
                {payInfo.upi.upiNumber ? <div><strong>UPI Number:</strong> <code>{payInfo.upi.upiNumber}</code></div> : null}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
                  <a href={payInfo.upi.link} className="rpt-btn-white" style={{ textDecoration: "none" }}>Open UPI app (phone)</a>
                  {payInfo.payment_link ? (
                    <a href={payInfo.payment_link} target="_blank" rel="noopener noreferrer" className="rpt-btn-white" style={{ textDecoration: "none" }}>Pay online</a>
                  ) : null}
                </div>
                <div className="s8-text-21">
                  After paying, enter the UTR / transaction ID and upload the screenshot below. Seats are added after approval.
                </div>
              </>
            ) : (
              <div className="s8-text-21">{payInfoError || "Loading payment details…"}</div>
            )}
          </div>

          <div className="s8-card-22">
            <strong className="s8-text-20">🏦 NEFT / Bank Transfer Details</strong>
            {payInfo?.neft ? (
              <>
                <div><strong>Name:</strong> {payInfo.neft.accountName}</div>
                <div><strong>Account Number:</strong> <code>{payInfo.neft.accountNumber}</code></div>
                <div><strong>IFSC:</strong> <code>{payInfo.neft.ifsc}</code></div>
                {payInfo.neft.swift ? <div><strong>SWIFT Code:</strong> <code>{payInfo.neft.swift}</code></div> : null}
                <div><strong>Bank Name:</strong> {payInfo.neft.bankName}</div>
                <div><strong>Branch:</strong> {payInfo.neft.branch}</div>
              </>
            ) : (
              <div className="s8-text-21">{payInfoError || "Loading payment details…"}</div>
            )}
          </div>
        </div>
      )}

      {/* License Calculator & Payment Submission Form (Hidden for Global Approvers) */}
      {!hasGlobalView && (
        <div
          className="s8-card-23"
        >
          <div
            className="s8-bar-2"
          >
            <div>
              <h3 className="s8-heading-4">
                License Calculator &amp; Payment Submission
              </h3>
              <p className="s8-text-22">
                Licenses are NOT added automatically on submission — seats and receipt are granted only after approval.
              </p>
            </div>
            <div className="s8-row-3">
              <span
                className="s8-card-3"
              >
                Total Seats: {licenseSummary.total_seats ?? 0}
              </span>
              <span
                className="s8-card-4"
              >
                Used: {licenseSummary.used_seats ?? 0}
              </span>
              <span
                className="s8-card-5"
              >
                Available: {licenseSummary.available_seats ?? 0}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmitRequest} className="s8-form-3">
            <div
              className="s8-grid-5"
            >
              <label className="s8-label-3">
                Users (Seats)
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={usersCount}
                  onChange={(e) => setUsersCount(e.target.value)}
                  required
                  className="s8-control-19"
                />
              </label>

              <label className="s8-label-3">
                Duration
                <select
                  value={durationMonths}
                  onChange={(e) => setDurationMonths(Number(e.target.value))}
                  className="s8-control-19"
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.months} value={opt.months}>
                      {opt.label} ({opt.months * 30} days)
                    </option>
                  ))}
                </select>
              </label>

              <label className="s8-label-3">
                Payment Mode
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="s8-control-19"
                >
                  <option value="bank_transfer">NEFT / Bank Transfer</option>
                  <option value="upi_manual">UPI ID / UPI Number</option>
                </select>
              </label>

              <label className="s8-label-3">
                UTR / Payment Reference *
                <input
                  type="text"
                  autoComplete="off"
                  placeholder="Enter UTR or transaction ID"
                  value={referenceNote}
                  onChange={(e) => setReferenceNote(e.target.value)}
                  required
                  className="s8-control-19"
                />
              </label>

              <label className="s8-label-3">
                PAN (Optional)
                <input
                  type="text"
                  autoComplete="off"
                  placeholder="e.g. ABCDE1234F"
                  value={panNumber}
                  onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                  className="s8-control-19"
                />
              </label>

              <label className="s8-label-3">
                GSTIN (Optional)
                <input
                  type="text"
                  autoComplete="off"
                  placeholder="e.g. 27ABCDE1234F1Z5"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  className="s8-control-19"
                />
              </label>

              <label className="s8-label-3">
                Payment Screenshot or NEFT PDF
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleProofFileChange}
                  className="s8-control-20"
                />
                {uploadingProof && (
                  <span className="s8-text-23">
                    Uploading proof...
                  </span>
                )}
                {uploadedProof && (
                  <span className="s8-text-24">
                    Uploaded: {uploadedProof.proof_name}
                  </span>
                )}
                {!uploadingProof && !uploadedProof && proofFile && (
                  <span className="s8-text-25">
                    Upload failed for {proofFile.name} — see error below.
                  </span>
                )}
              </label>
            </div>

            <div
              className="s8-bar-9"
            >
              <div className="s8-div-6">
                <div>
                  <strong>Slab:</strong> {quote.slabLabel} ·{" "}
                  <strong>Rate:</strong> {formatINR(quote.ratePerMonth)} / user / month
                  ({formatINR(quote.perUserTotal)} / user for {quote.months} mo)
                </div>
                <div className="s8-text-26">
                  Calculated Amount: {formatINR(quote.totalAmount)}{" "}
                  <span className="s8-text-27">
                    (No GST collected currently)
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || uploadingProof}
                className="s8-btn-28"
              >
                {submitting ? "Submitting..." : "Submit Payment for Approval"}
              </button>
            </div>

            <div
              className="s8-card-24"
            >
              <strong>GST Disclaimer:</strong> GST is additional on this pricing. Currently we are not collecting GST, so a GST invoice is not provided yet (only a standard receipt/invoice is generated once approved). Once GST billing starts, an additional <strong>18% GST</strong> will apply and a GST invoice will be issued.
            </div>
          </form>

          {errorMsg && (
            <div
              className="s8-card-25"
            >
              {errorMsg}
            </div>
          )}
        </div>
      )}

      {/* Structured Transactions Queue */}
      <div
        className="s8-card-26"
      >
        <div
          className="s8-bar-4"
        >
          <h4 className="s8-heading-5">
            Transactions &amp; Verification Queue ({filteredTransactions.length})
          </h4>
          <div className="s8-row-5">
            {hasGlobalView && tenantOptions.length > 0 && (
              <select
                value={tenantFilter}
                onChange={(e) => setTenantFilter(e.target.value)}
                className="s8-control-21"
              >
                <option value="all">All Tenants ({tenantOptions.length})</option>
                {tenantOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              autoComplete="off"
              placeholder="Search receipt ID, tenant, UTR..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="s8-control-22"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="s8-control-21"
            >
              <option value="all">All Statuses ({transactions.length})</option>
              <option value="pending">Pending Approval ({pendingTransactions.length})</option>
              <option value="paid">Approved / Paid</option>
              <option value="rejected">Rejected</option>
            </select>
            <button
              type="button"
              onClick={loadTransactions}
              disabled={loading}
              className="s8-btn-29"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        {canDownloadRecords && (
          <RecordsToolbar
            filter={dateFilter}
            onFilter={setDateFilter}
            selectedCount={pickedIds.length}
            totalCount={filteredTransactions.length}
            busy={dlBusy}
            progress={dlProgress}
            downloadLabel="Download ZIP"
            onDownload={() =>
              runDownload(
                pickedIds.length
                  ? filteredTransactions.filter((t) => pickedIds.includes(t.id))
                  : filteredTransactions,
                pickedIds.length ? "selected" : `${statusFilter}_${dateFilterLabel(dateFilter)}`
              )
            }
          />
        )}

        <div className="s8-scroll">
          <table
            className="s8-table-2"
          >
            <thead>
              <tr className="s8-thead-2">
                {canDownloadRecords && (
                  <th className="s8-cell-7">
                    <input
                      type="checkbox"
                      aria-label="Select all shown"
                      checked={filteredTransactions.length > 0 && pickedIds.length === filteredTransactions.length}
                      onChange={(e) => setPickedIds(e.target.checked ? filteredTransactions.map((t) => t.id) : [])}
                    />
                  </th>
                )}
                <th className="s8-cell-7">Tenant</th>
                <th className="s8-cell-7">Tracking / Receipt ID</th>
                <th className="s8-cell-7">Payment Request Date &amp; Time</th>
                <th className="s8-cell-7">Users / Duration</th>
                <th className="s8-cell-7">Amount</th>
                <th className="s8-cell-7">Mode / UTR</th>
                <th className="s8-cell-7">PAN / GSTIN</th>
                <th className="s8-cell-7">Attachment</th>
                <th className="s8-cell-7">Status</th>
                <th className="s8-cell-7">Action / Receipt</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={12} className="s8-cell-8">
                    No matching license transactions found.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const amountRupees = Number(tx.amount || 0) / 100;
                  const isPending = tx.status === "pending";
                  const isPaid = tx.status === "paid";
                  const proofUrl = tx.proof_url || tx.metadata?.proof_url || "";
                  const proofName = tx.proof_name || tx.metadata?.proof_name || "";
                  const txPan = tx.pan_number || tx.metadata?.pan_number || "";
                  const txGstin = tx.gstin || tx.metadata?.gstin || "";
                  const trackingId = getTrackingId(tx);

                  return (
                    <tr key={tx.id} className="s8-thead-5">
                      {canDownloadRecords && (
                        <td className="s8-cell-7">
                          <input
                            type="checkbox"
                            aria-label="Select row"
                            checked={pickedIds.includes(tx.id)}
                            onChange={(e) =>
                              setPickedIds((p) => (e.target.checked ? [...p, tx.id] : p.filter((x) => x !== tx.id)))
                            }
                          />
                        </td>
                      )}
                      <td className="s8-cell-10">
                        {getTenantLabel(tx, tenants)}
                      </td>
                      <td className="s8-cell-9">
                        {trackingId}
                      </td>
                      <td className="s8-cell-11">
                        <div>{fmtDateTime(tx.created_at) || "—"}</div>
                        {isPaid && tx.paid_at ? (
                          <div style={{ fontSize: 12, opacity: 0.75 }}>Approved: {fmtDateTime(tx.paid_at)}</div>
                        ) : null}
                      </td>
                      <td className="s8-cell-7">
                        +{tx.seats_added} users · {tx.duration_days}d
                        {isPaid && tx.license_starts_at ? (
                          <div style={{ fontSize: 12, opacity: 0.75 }}>Starts: {fmtDateTime(tx.license_starts_at)}</div>
                        ) : null}
                      </td>
                      <td className="s8-cell-10">
                        {formatINR(amountRupees)}
                      </td>
                      <td className="s8-cell-13">
                        <div>{tx.gateway}</div>
                        <div>
                          UTR:{" "}
                          <code>
                            {tx.metadata?.reference_note || tx.gateway_payment_id || "—"}
                          </code>
                        </div>
                      </td>
                      <td className="s8-cell-13">
                        {txPan || txGstin ? (
                          <div>
                            {txPan && <div>PAN: {txPan}</div>}
                            {txGstin && <div>GST: {txGstin}</div>}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="s8-cell-11">
                        {proofUrl || proofName ? (
                          <div className="s8-div-3">
                            <span
                              className="s8-text-28"
                              title={proofName || "Attached Proof"}
                            >
                              {proofName || "Attached Proof"}
                            </span>
                            {proofUrl ? (
                              <button
                                type="button"
                                onClick={() => setPreviewProofTx(tx)}
                                className="s8-btn-30"
                              >
                                View Proof
                              </button>
                            ) : (
                              <span className="s8-text-14">
                                Stored
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="s8-text-29">No file</span>
                        )}
                      </td>
                      <td className="s8-cell-7">
                        <span
                          className="s8-text-13" style={{ "--s8-background": isPaid ? "#dcfce7" : isPending ? "#fef9c3" : "#fee2e2", "--s8-color": isPaid ? "#166534" : isPending ? "#854d0e" : "#991b1b" }}
                        >
                          {isPending ? "pending approval" : tx.status}
                        </span>
                        {isPaid && tx.approved_by_display ? (
                          <div style={{ fontSize: 12, marginTop: 4 }}>By {tx.approved_by_display}</div>
                        ) : null}
                        {tx.status === "rejected" ? (
                          <div style={{ fontSize: 12, marginTop: 4, maxWidth: 220 }}>
                            {tx.rejected_by_display ? <div>Declined by {tx.rejected_by_display}</div> : null}
                            {tx.rejected_at ? <div>{fmtDateTime(tx.rejected_at)}</div> : null}
                            <div><strong>Reason:</strong> {tx.rejection_reason || "—"}</div>
                          </div>
                        ) : null}
                      </td>
                      <td className="s8-cell-7">
                        <div className="s8-row-12">
                          {isPending && canApprove && (
                            <>
                              <button
                                type="button"
                                disabled={actionId === tx.id}
                                onClick={() => openApprovalDialog(tx, "approve")}
                                className="s8-btn-31"
                              >
                                {actionId === tx.id ? "Approving..." : "Approve…"}
                              </button>
                              <button
                                type="button"
                                disabled={actionId === tx.id}
                                onClick={() => openApprovalDialog(tx, "reject")}
                                className="s8-btn-32"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {isPending && !canApprove && (
                            <span className="s8-text-30">
                              Waiting for Approval
                            </span>
                          )}
                          {isPaid && (
                            <button
                              type="button"
                              onClick={() => viewReceipt(describeRecord("payment", tx, tenants), company)}
                              className="s8-btn-33"
                            >
                              View Receipt
                            </button>
                          )}
                          {canDownloadRecords && (
                            <button
                              type="button"
                              disabled={dlBusy}
                              onClick={() => runDownload([tx])}
                              className="s8-btn-33"
                              title="ZIP: customer file + CSV details (+ receipt when paid)"
                            >
                              Download
                            </button>
                          )}
                          {isPaid && (
                            <button
                              type="button"
                              onClick={() => downloadReceiptPdf(describeRecord("payment", tx, tenants), company)}
                              className="s8-btn-33"
                              title="Download the receipt as a PDF"
                            >
                              Receipt file
                            </button>
                          )}
                          {!isPending && !isPaid && (
                            <span className="s8-text-31">—</span>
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

        {hasGlobalView && profile?.role === "super_admin" && (
          <RecordsDeletePanel
            type="payments"
            token={session?.access_token}
            tenantId={tenantFilter !== "all" ? tenantFilter : ""}
            onNotify={onNotify}
            onDone={loadTransactions}
            onBackup={({ from, to, status }) => {
              const f = { mode: "range", day: "", from, to };
              const list = (transactions || []).filter(
                (t) =>
                  matchesDateFilter(t.created_at, f) &&
                  (status === "paid" ? t.status === "paid" : status === "rejected" ? t.status === "rejected" : ["paid", "rejected"].includes(t.status)) &&
                  (tenantFilter === "all" || String(t.tenant_id) === tenantFilter)
              );
              if (!list.length) return onNotify?.("No records to back up for this filter.");
              runDownload(list, "backup");
            }}
          />
        )}

        {Array.isArray(licenseHistory) && licenseHistory.length > 0 && (
          <div className="s8-text-32">
            <strong>Active License Periods:</strong> {licenseHistory.length} period(s) on file.
          </div>
        )}
      </div>

      {/* Proof Preview Modal / Card (Image or PDF) */}
      {previewProofTx && (
        <div
          className="s8-card-27"
        >
          <div
            className="s8-bar-3"
          >
            <div>
              <h4 className="s8-heading-5">
                Payment Proof —{" "}
                {previewProofTx.proof_name ||
                  previewProofTx.metadata?.proof_name ||
                  "Attachment"}
              </h4>
              <p className="s8-text-33">
                Tenant: <strong>{getTenantLabel(previewProofTx, tenants)}</strong> · ID:{" "}
                <code>{getTrackingId(previewProofTx)}</code> · UTR:{" "}
                {previewProofTx.metadata?.reference_note || "—"}
              </p>
            </div>
            <div className="s8-row-8">
              {(previewProofTx.proof_url || previewProofTx.metadata?.proof_url) && (
                <a
                  href={previewProofTx.proof_url || previewProofTx.metadata?.proof_url}
                  target="_blank"
                  rel="noreferrer"
                  className="s8-card-28"
                >
                  Open in New Tab
                </a>
              )}
              <button
                type="button"
                onClick={() => setPreviewProofTx(null)}
                className="s8-btn-34"
              >
                Close
              </button>
            </div>
          </div>

          {!(previewProofTx.proof_url || previewProofTx.metadata?.proof_url) ? (
            <div className="s8-text-34">
              Attachment file URL is unavailable or no file was stored for this request.
            </div>
          ) : String(
              previewProofTx.proof_type || previewProofTx.metadata?.proof_type || ""
            ).includes("pdf") ? (
            <iframe
              src={previewProofTx.proof_url || previewProofTx.metadata?.proof_url}
              title="Payment Proof PDF"
              className="s8-iframe"
            />
          ) : (
            <img
              src={previewProofTx.proof_url || previewProofTx.metadata?.proof_url}
              alt="Payment Proof Screenshot"
              className="s8-img"
            />
          )}
        </div>
      )}

      {/* Approved Payment Receipt / Invoice Card */}
      {activeInvoiceTx && (
        <div
          className="s8-card-29"
        >
          <div
            className="s8-bar-3"
          >
            <div>
              <h4 className="s8-heading-8">
                Payment Receipt — {getTrackingId(activeInvoiceTx)}
              </h4>
              <p className="s8-text-33">
                Tenant: <strong>{getTenantLabel(activeInvoiceTx, tenants)}</strong> · Standard Non-GST Receipt
              </p>
            </div>
            <div className="s8-row-8">
              <button
                type="button"
                onClick={() => window.print()}
                className="s8-btn-24"
              >
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setActiveInvoiceTx(null)}
                className="s8-btn-34"
              >
                Close
              </button>
            </div>
          </div>

          <div
            className="s8-grid-6"
          >
            <div>
              <strong>Tenant:</strong> {getTenantLabel(activeInvoiceTx, tenants)}
            </div>
            <div>
              <strong>Tracking / Receipt ID:</strong> <code>{getTrackingId(activeInvoiceTx)}</code>
            </div>
            <div>
              <strong>Payment Mode:</strong> {activeInvoiceTx.gateway}
            </div>
            <div>
              <strong>UTR / Reference:</strong>{" "}
              {activeInvoiceTx.metadata?.reference_note ||
                activeInvoiceTx.gateway_payment_id ||
                "—"}
            </div>
            <div>
              <strong>PAN:</strong>{" "}
              {activeInvoiceTx.pan_number ||
                activeInvoiceTx.metadata?.pan_number ||
                "—"}
            </div>
            <div>
              <strong>GSTIN:</strong>{" "}
              {activeInvoiceTx.gstin || activeInvoiceTx.metadata?.gstin || "—"}
            </div>
            <div>
              <strong>Licenses Added:</strong> +{activeInvoiceTx.seats_added} users (
              {activeInvoiceTx.duration_days} days)
            </div>
            <div>
              <strong>Amount Paid:</strong>{" "}
              {formatINR(Number(activeInvoiceTx.amount || 0) / 100)}
            </div>
            <div>
              <strong>Approved At:</strong>{" "}
              {activeInvoiceTx.paid_at
                ? new Date(activeInvoiceTx.paid_at).toLocaleString()
                : "Approved"}
            </div>
          </div>

          <p className="s8-text-35">
            GST Note: GST is additional on pricing. Currently GST is not collected so no GST invoice is issued; once GST starts, 18% GST will apply with a GST invoice.
          </p>
        </div>
      )}
      {dialog && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: "fixed", inset: 0, zIndex: 10000, display: "grid", placeItems: "center", padding: 16, background: "rgba(15,23,42,.5)" }}
          onClick={(e) => { if (e.target === e.currentTarget) setDialog(null); }}
        >
          <div style={{ width: "min(460px, 100%)", background: "#fff", color: "#0f172a", borderRadius: 12, padding: 20, boxShadow: "0 20px 50px rgba(15,23,42,.35)", display: "grid", gap: 12 }}>
            <h4 style={{ margin: 0, fontSize: 17 }}>
              {dialog.action === "approve" ? "Approve payment & activate licence" : "Decline payment"}
            </h4>
            <div style={{ fontSize: 13, color: "#475569" }}>
              <strong>{getTenantLabel(dialog.tx, tenants)}</strong> · {getTrackingId(dialog.tx)} · +{dialog.tx.seats_added} users ({dialog.tx.duration_days}d) · {formatINR(Number(dialog.tx.amount || 0) / 100)}
              <div>Request received: {fmtDateTime(dialog.tx.created_at) || "—"}</div>
            </div>
            {dialog.action === "approve" ? (
              <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
                <span><strong>Licence start date</strong> (licence is active from this day)</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => { setStartDate(e.target.value); setDialogError(""); }}
                  style={{ padding: "8px 10px", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 14 }}
                />
                <small style={{ color: "#64748b" }}>
                  Today = active immediately. Pick a later date (e.g. the customer&apos;s due date) to start the licence then; it runs for {dialog.tx.duration_days} days from that day.
                </small>
              </label>
            ) : (
              <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
                <span><strong>Reason for declining</strong> (required)</span>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={rejectReason}
                  onChange={(e) => { setRejectReason(e.target.value); setDialogError(""); }}
                  placeholder="e.g. UTR not found in bank statement"
                  style={{ padding: "8px 10px", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 14, resize: "vertical" }}
                />
              </label>
            )}
            {dialogError ? <div style={{ color: "#b91c1c", fontSize: 13 }}>{dialogError}</div> : null}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setDialog(null)} style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDialog}
                style={{ padding: "8px 16px", borderRadius: 8, border: 0, color: "#fff", cursor: "pointer", background: dialog.action === "approve" ? "#16a34a" : "#dc2626" }}
              >
                {dialog.action === "approve" ? "Approve & activate" : "Save decline"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
