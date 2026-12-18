function pdfEscape(text) {
  return String(text ?? "")
    .replace(/[^\x20-\x7E]/g, "-")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

export function buildReceiptPdfBytes({
  company = {},
  receiptNumber = "",
  tenantName = "",
  transactionDate = "",
  paymentMethod = "",
  reference = "",
  seats = 0,
  months = 0,
  amountRupees = 0,
  couponCode = "",
  discountPercent = 0,
  status = "PAID",
  approvedBy = "",
}) {
  const lines = [
    `${company.name || "S2C Billing"} - PAYMENT RECEIPT`,
    "------------------------------------------------------------",
    `Receipt No:      ${receiptNumber \vert{}\vert{} "-"}`, `Status:          ${String(status || "PAID").toUpperCase()}`,
    `Tenant Name:     ${tenantName || "-"}`,
    `Transaction Date:${transactionDate ? ` ${transactionDate}` : " -"}`,
    `Payment Method:  ${paymentMethod \vert{}\vert{} "-"}`, `Reference / UTR: ${reference || "-"}`,
    `Seats / Months:  ${seats \vert{}\vert{} 0} users / ${months || 0} month(s)`,
    couponCode
      ? `Coupon Applied:  ${couponCode} (${discountPercent || 0}% off)`
      : "Coupon Applied:  None",
    `Amount Paid:     INR ${Number(amountRupees || 0).toFixed(2)}`,
    `Approved By:     ${approvedBy || "-"}`,
    "------------------------------------------------------------",
    company.address ? `Address: ${company.address}` : "", company.gstin ? `GSTIN:   ${company.gstin}` : "",
    company.pan ? `PAN:     ${company.pan}` : "", company.email \vert{}\vert{} company.phone ? `Contact: ${[company.email, company.phone].filter(Boolean).join(" | ")}`
      : "",
  ].filter(Boolean);

  const contentOps = ["BT", "/F1 11 Tf", "50 760 Td", "16 TL"];
  lines.forEach((line, idx) => {
    if (idx === 0) {
      contentOps.push("/F2 14 Tf", `(${pdfEscape(line)}) Tj`, "/F1 11 Tf"); } else { contentOps.push("T*", `(${pdfEscape(line)}) Tj`);
    }
  });
  contentOps.push("ET");
  const streamStr = contentOps.join("\n");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`; pdf += "0000000000 65535 f \n"; for (let i = 1; i <= objects.length; i += 1) { pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

export function triggerPdfDownload(filename, pdfBytes) {
  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.toLowerCase().endsWith(".pdf") ? filename : `${filename}.pdf`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500); } ```  ---  ### 2. `lib/billingRecords.js` ```javascript import { buildZip } from "@/lib/zipBuilder"; import { buildReceiptPdfBytes } from "@/lib/pdfReceipt";  export const DEFAULT_DATE_FILTER = { mode: "all", date: "", from: "", to: "", };  export function dateFilterLabel(filter = DEFAULT_DATE_FILTER) { if (!filter \vert{}\vert{} filter.mode === "all") return "all"; if (filter.mode === "today") return "today"; if (filter.mode === "yesterday") return "yesterday"; if (filter.mode === "day") return filter.date \vert{}\vert{} "day"; if (filter.mode === "range") return `${filter.from || "start"}_to_${filter.to \vert{}\vert{} "end"}`; return "all"; }  export function matchesDateFilter(value, filter = DEFAULT_DATE_FILTER) { if (!filter \vert{}\vert{} filter.mode === "all") return true; if (!value) return false; const ts = new Date(value).getTime(); if (Number.isNaN(ts)) return false;  const now = new Date(); const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(); const endOfToday = startOfToday + 86400000 - 1; const startOfYesterday = startOfToday - 86400000;  if (filter.mode === "today") return ts >= startOfToday && ts <= endOfToday; if (filter.mode === "yesterday") return ts >= startOfYesterday && ts < startOfToday; if (filter.mode === "day") { if (!filter.date) return true; const d = new Date(`${filter.date}T00:00:00`).getTime();
    return ts >= d && ts < d + 86400000;
  }
  if (filter.mode === "range") {
    if (filter.from) {
      const f = new Date(`${filter.from}T00:00:00`).getTime(); if (ts < f) return false; } if (filter.to) { const t = new Date(`${filter.to}T23:59:59.999`).getTime();
      if (ts > t) return false;
    }
    return true;
  }
  return true;
}

export function sanitizeFolderName(name) {
  const cleaned = String(name || "Tenant")
    .replace(/\(ID:[^)]+\)/gi, "")
    .replace(/^CUST-[A-Z0-9]+[_-]?/i, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "Tenant";
}

function csvCell(val) {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`; }  function toCsv(headers, rows) { const head = headers.map(csvCell).join(","); const body = rows.map((r) => r.map(csvCell).join(",")).join("\n"); return `${head}\n${body}`; }  function formatRemaining(endsAt) { if (!endsAt) return "—"; const diffMs = new Date(endsAt).getTime() - Date.now(); if (diffMs <= 0) return "Expired"; return `${Math.ceil(diffMs / 86400000)} days left`;
}

function resolveTenantName(item, tenants = []) {
  if (item?.tenant_name) return item.tenant_name;
  if (item?.metadata?.tenant_name) return item.metadata.tenant_name;
  const matched = (tenants || []).find((t) => String(t.id) === String(item?.tenant_id));
  if (matched?.name) return matched.name;
  if (String(item?.tenant_id || "").toLowerCase() === "1d6f9b9e-5a55-4352-a8c2-f5b51c74827e") {
    return "Simple2call";
  }
  return item?.legal_name || "Tenant";
}

function triggerBlobDownload(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function fetchFileBytes(url) {
  if (!url) return null;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`); const buf = await res.arrayBuffer(); return new Uint8Array(buf); }  export async function downloadRecords({ kind, items = [], tenants = [], company = {}, resolveApprover, filterLabel = "all", onProgress, }) { const list = Array.isArray(items) ? items : []; if (list.length === 0) { return { ok: false, error: "No records to export." }; }  if (kind === "license") { const headers = [ "Tenant", "Seats", "Validity Status", "Transaction Date", "Valid From", "Valid Till", "Remaining", "Approved By (ID, Name & Role)", "License / Receipt Details", ]; const rows = list.map((item) => { const tenantName = resolveTenantName(item, tenants); const seats = Number(item.seat_count ?? item.seats_added ?? 0); const now = Date.now(); const end = item.ends_at ? new Date(item.ends_at).getTime() : 0; const start = item.starts_at ? new Date(item.starts_at).getTime() : 0; const statusLabel = end && end < now ? "Expired" : start && start > now ? "Scheduled" : "Active"; const approverLabel = typeof resolveApprover === "function" ? resolveApprover(item) : item.approved_by_display \vert{}\vert{} item.approved_by_name \vert{}\vert{} item.approved_by \vert{}\vert{} "—";  return [ tenantName, seats >= 0 ? `+${seats}` : seats,
        statusLabel,
        item.transaction_date || item.created_at || "",
        item.starts_at || "",
        item.ends_at || "",
        statusLabel === "Expired" ? "Expired" : formatRemaining(item.ends_at),
        approverLabel,
        item.reason || "License allocation",
      ];
    });
    const csv = toCsv(headers, rows);
    triggerBlobDownload(
      `license-history_${sanitizeFolderName(filterLabel)}.csv`, new Blob([csv], { type: "text/csv;charset=utf-8" }) ); return { ok: true, count: list.length }; }  // Group KYC or Payments into ONE folder per Tenant Name const groups = new Map(); for (const item of list) { const tenantName = resolveTenantName(item, tenants); const folder = sanitizeFolderName(tenantName); if (!groups.has(folder)) groups.set(folder, { tenantName, records: [] }); groups.get(folder).records.push(item); }  const zipFiles = []; const notes = []; let failed = 0; let done = 0;  for (const [folder, group] of groups.entries()) { const { tenantName, records } = group;  if (kind === "kyc") { const headers = [ "Tenant", "Legal Name", "PAN", "GSTIN", "Transaction Date", "Status", "Document Name", "Approved By", ]; const rows = records.map((r) => [ tenantName, r.legal_name \vert{}\vert{} "", r.pan_number \vert{}\vert{} "", r.gstin \vert{}\vert{} "", r.transaction_date \vert{}\vert{} r.updated_at \vert{}\vert{} r.created_at \vert{}\vert{} "", r.status \vert{}\vert{} "pending", r.document_name \vert{}\vert{} "", r.approved_by_name \vert{}\vert{} r.approved_by_department \vert{}\vert{} r.approved_by \vert{}\vert{} "", ]); zipFiles.push({ name: `${folder}/${folder}_KYC.csv`, data: toCsv(headers, rows), });  for (const r of records) { done += 1; onProgress?.(done, list.length); if (!r.document_url) continue; try { const bytes = await fetchFileBytes(r.document_url); const rawName = r.document_name \vert{}\vert{} `${folder}_kyc_doc`;
          zipFiles.push({
            name: `${folder}/attachments/${sanitizeFolderName(rawName.replace(/\.[^.]+$/, ""))}${
              rawName.includes(".") ? rawName.slice(rawName.lastIndexOf(".")) : ""
            }`,
            data: bytes,
          });
        } catch (err) {
          failed += 1;
          notes.push(`KYC attachment failed for ${tenantName} (${r.id \vert{}\vert{} ""}): ${err.message}`);
        }
      }
    } else {
      const headers = [
        "Tenant",
        "Receipt / Invoice",
        "Transaction Date",
        "Seats",
        "Months",
        "Amount (INR)",
        "Coupon",
        "Payment Method",
        "UTR / Reference",
        "Status",
        "Proof File",
        "Approved By",
      ];
      const rows = records.map((r) => {
        const amt = Number(r.amount || 0) / 100;
        const meta = r.metadata || {};
        return [
          tenantName,
          r.receipt_number || r.tracking_id || r.gateway_order_id || r.id || "",
          r.transaction_date || r.paid_at || r.created_at || "",
          r.seats_added || 0,
          meta.months || Math.max(1, Math.round((r.duration_days || 30) / 30)),
          amt.toFixed(2),
          meta.coupon_code || "",
          meta.payment_method || r.gateway || "",
          r.gateway_payment_id || meta.reference_note || "",
          r.status || "",
          r.proof_name || meta.proof_name || "",
          r.approved_by_display || meta.approved_by_display || "",
        ];
      });
      zipFiles.push({
        name: `${folder}/${folder}_Payments.csv`,
        data: toCsv(headers, rows),
      });

      for (const r of records) {
        done += 1;
        onProgress?.(done, list.length);
        const meta = r.metadata || {};
        const receiptNo = r.receipt_number || r.tracking_id || r.gateway_order_id || r.id || "RCPT";
        const proofUrl = r.proof_url || meta.proof_url;
        const proofName = r.proof_name || meta.proof_name;

        if (proofUrl) {
          try {
            const bytes = await fetchFileBytes(proofUrl);
            const ext = proofName && proofName.includes(".") ? proofName.slice(proofName.lastIndexOf(".")) : ".bin";
            zipFiles.push({
              name: `${folder}/attachments/${folder}_${sanitizeFolderName(receiptNo)}${ext}`,
              data: bytes,
            });
          } catch (err) {
            failed += 1;
            notes.push(`Payment proof failed for ${tenantName} (${receiptNo}):${err.message}`);
          }
        }

        if (String(r.status || "").toLowerCase() === "paid") {
          const pdfBytes = buildReceiptPdfBytes({
            company,
            receiptNumber: receiptNo,
            tenantName,
            transactionDate: r.transaction_date || r.paid_at || r.created_at || "",
            paymentMethod: meta.payment_method || r.gateway || "",
            reference: r.gateway_payment_id || meta.reference_note || "",
            seats: r.seats_added || 0,
            months: meta.months || Math.max(1, Math.round((r.duration_days || 30) / 30)),
            amountRupees: Number(r.amount || 0) / 100,
            couponCode: meta.coupon_code || "",
            discountPercent: meta.discount_percent || 0,
            status: "PAID",
            approvedBy: r.approved_by_display || meta.approved_by_display || "",
          });
          zipFiles.push({
            name: `${folder}/receipts/${folder}_${sanitizeFolderName(receiptNo)}.pdf`, data: pdfBytes, }); } } } }  if (notes.length > 0) { zipFiles.push({ name: "_notes.txt", data: notes.join("\n") }); }  const blob = buildZip(zipFiles); triggerBlobDownload( `${kind}-export_${sanitizeFolderName(filterLabel)}.zip`, blob ); return { ok: true, count: list.length, failed }; } ```  ---  ### 3. `app/components/account-setup/LicenseHistoryTab.jsx` *(Only the `RecordsToolbar` `onDownload` prop changes from your previous copy—here is the full file with `resolveApprover` wired in)* ```jsx "use client";  import { useMemo, useState } from "react"; import RecordsToolbar from "@/app/components/billing/RecordsToolbar"; import { DEFAULT_DATE_FILTER, matchesDateFilter, downloadRecords } from "@/lib/billingRecords";  function formatDateTime(value) { if (!value) return "—"; const d = new Date(value); if (Number.isNaN(d.getTime())) return "—"; return d.toLocaleString(); }  function getLicenseValidityStatus(period) { const now = Date.now(); const start = period?.starts_at ? new Date(period.starts_at).getTime() : 0; const end = period?.ends_at ? new Date(period.ends_at).getTime() : 0; if (end && end < now) return { label: "Expired", tone: "expired" }; if (start && start > now) return { label: "Scheduled", tone: "scheduled" }; return { label: "Active", tone: "active" }; }  function getRemainingDays(endsAt) { if (!endsAt) return "—"; const diffMs = new Date(endsAt).getTime() - Date.now(); if (diffMs <= 0) return "0 days"; return `${Math.ceil(diffMs / (1000 * 60 * 60 * 24))} days left`;
}

export function resolveTenantNameFromRecord(item, tenants = []) {
  if (item?.tenant_name) return item.tenant_name;
  const matched = (tenants || []).find((t) => String(t.id) === String(item?.tenant_id));
  if (matched?.name) return matched.name;
  const reasonStr = String(item?.reason || "");
  const parenMatch = reasonStr.match(/\(([^()]+)\)/);
  if (parenMatch?.[1]) return parenMatch[1];
  if (String(item?.tenant_id || "").toLowerCase() === "1d6f9b9e-5a55-4352-a8c2-f5b51c74827e") {
    return "Simple2call";
  }
  return item?.tenant_id ? `Tenant (${String(item.tenant_id).slice(0, 8)})` : "Global / Unassigned";
}

function resolveApproverDisplay(item, { isCustomerView = false } = {}) {
  const explicitDisplay = String(item?.approved_by_display || "").trim();
  const approverName = String(item?.approved_by_name || item?.approved_by_email || "").trim();
  const approverUserId = String(item?.approved_by_user_id || "").trim();
  const approverRole = String(item?.approved_by_role || item?.approver_role || "").trim().toLowerCase();
  const approverId = String(
    item?.approved_by_id || item?.approved_by || item?.changed_by_id || item?.changed_by || ""
  ).trim();
  const reason = String(item?.reason || "");

  const isBillingApprover =
    approverRole === "billing" ||
    approverRole === "billing_admin" ||
    /billing/i.test(explicitDisplay) ||
    /billing/i.test(reason);

  const isSuperAdminApprover =
    approverRole === "super_admin" ||
    /super\s*admin/i.test(explicitDisplay) ||
    /super\s*admin/i.test(reason);

  if (isCustomerView) {
    if (isBillingApprover) return "Approved by Billing Admin";
    if (isSuperAdminApprover) return "Approved by Super Admin";
    if (/noc|support/i.test(reason)) return "Approved by NOC (Support Team)";
    if (/trial/i.test(reason)) return "System Trial";
    return explicitDisplay || approverName || "—";
  }

  const roleTitle = isBillingApprover
    ? "Billing"
    : isSuperAdminApprover
    ? "Super Admin"
    : approverRole || (explicitDisplay ? "Admin" : "");

  const idPart = approverUserId || approverId;
  if (roleTitle && approverName && idPart) return `${roleTitle} —${approverName} (ID: ${idPart})`; if (roleTitle && idPart) return `${roleTitle} (ID: ${idPart})`; if (explicitDisplay) return idPart && !explicitDisplay.includes(idPart) ? `${explicitDisplay} (ID: ${idPart})` : explicitDisplay; if (approverName && idPart) return `${approverName} (ID: ${idPart})`; if (idPart) return `ID: ${idPart}`;
  if (roleTitle) return roleTitle;
  if (/trial/i.test(reason)) return "System Trial";
  return "—";
}

export default function LicenseHistoryTab({
  tenants = [],
  licenseHistory = [],
  isAuditViewer,
  isCustomerView,
}) {
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyTenantFilter, setHistoryTenantFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState(DEFAULT_DATE_FILTER);
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");

  const historyTenantOptions = useMemo(() => {
    const map = new Map();
    for (const item of Array.isArray(licenseHistory) ? licenseHistory : []) {
      const label = resolveTenantNameFromRecord(item, tenants);
      const key = String(item.tenant_id || label);
      map.set(key, label);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [licenseHistory, tenants]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const fromMs = periodFrom ? new Date(`${periodFrom}T00:00:00`).getTime() : null; const toMs = periodTo ? new Date(`${periodTo}T23:59:59.999`).getTime() : null;

    return (Array.isArray(licenseHistory) ? licenseHistory : []).filter((item) => {
      const status = getLicenseValidityStatus(item);
      if (historyFilter !== "all" && status.tone !== historyFilter) return false;
      const tenantName = resolveTenantNameFromRecord(item, tenants);
      const tenantKey = String(item.tenant_id || tenantName);
      if (historyTenantFilter !== "all" && tenantKey !== historyTenantFilter) return false;

      const txDate = item.transaction_date || item.starts_at || item.created_at;
      if (!matchesDateFilter(txDate, dateFilter)) return false;

      if (fromMs || toMs) {
        const s = item.starts_at ? new Date(item.starts_at).getTime() : -Infinity;
        const e = item.ends_at ? new Date(item.ends_at).getTime() : Infinity;
        if (fromMs && e < fromMs) return false;
        if (toMs && s > toMs) return false;
      }

      if (!q) return true;
      const approverText = resolveApproverDisplay(item, { isCustomerView });
      const hay = [tenantName, approverText, item.reason, item.id, item.tenant_id, item.seat_count]
        .filter((v) => v !== undefined && v !== null)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [licenseHistory, historySearch, historyFilter, historyTenantFilter, dateFilter, periodFrom, periodTo, tenants, isCustomerView]);

  return (
    <div className="s8-card-17">
      <div className="s8-bar-4">
        <div>
          <h3 className="s8-heading-8">License History &amp; Validity ({filteredHistory.length})</h3>
          <p className="s8-text">
            {isAuditViewer
              ? "Inspect tenant name, seat allocations, transaction dates, validity periods, approver details, and receipt/tracking IDs."
              : "Inspect your tenant seat allocations, transaction dates, validity periods, approval status, and receipt/tracking IDs."}
          </p>
        </div>

        <div className="s8-row-2">
          {isAuditViewer && historyTenantOptions.length > 0 && (
            <select
              value={historyTenantFilter}
              onChange={(e) => setHistoryTenantFilter(e.target.value)}
              className="s8-control-21"
            >
              <option value="all">All Tenants</option>
              {historyTenantOptions.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}
          <input
            type="text"
            name="license_history_search"
            autoComplete="off"
            placeholder="Search tenant, approver, receipt ID..."
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            className="s8-control-22"
          />
          <select
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value)}
            className="s8-control-21"
          >
            <option value="all">All Validity States</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="scheduled">Scheduled</option>
          </select>
          <input type="date" aria-label="License period from" value={periodFrom} onChange={(e) => setPeriodFrom(e.target.value)} className="s8-control-21" />
          <input type="date" aria-label="License period to" value={periodTo} onChange={(e) => setPeriodTo(e.target.value)} className="s8-control-21" />
        </div>
      </div>

      {isAuditViewer && (
        <RecordsToolbar
          filter={dateFilter}
          onFilter={setDateFilter}
          totalCount={filteredHistory.length}
          downloadLabel="Download CSV"
          onDownload={() =>
            downloadRecords({
              kind: "license",
              items: filteredHistory,
              tenants,
              resolveApprover: (item) => resolveApproverDisplay(item, { isCustomerView }),
            })
          }
        />
      )}

      <div className="s8-scroll">
        <table className="s8-table-2">
          <thead>
            <tr className="s8-thead-2">
              <th className="s8-cell-7">Tenant</th>
              <th className="s8-cell-7">Seats</th>
              <th className="s8-cell-7">Validity Status</th>
              <th className="s8-cell-7">Transaction Date</th>
              <th className="s8-cell-7">Valid From</th>
              <th className="s8-cell-7">Valid Till</th>
              <th className="s8-cell-7">Remaining</th>
              <th className="s8-cell-7">{isAuditViewer ? "Approved By (ID, Name & Role)" : "Approval"}</th>
              <th className="s8-cell-7">License / Receipt Details</th>
            </tr>
          </thead>
          <tbody>
            {filteredHistory.length === 0 ? (
              <tr>
                <td colSpan={9} className="s8-cell-8">No license history entries match your filter.</td>
              </tr>
            ) : (
              filteredHistory.map((item, idx) => {
                const status = getLicenseValidityStatus(item);
                const seats = Number(item.seat_count ?? item.seats_added ?? 0);
                const tenantName = resolveTenantNameFromRecord(item, tenants);
                const approverLabel = resolveApproverDisplay(item, { isCustomerView });
                return (
                  <tr key={item.id || idx} className="s8-thead-5">
                    <td className="s8-cell-15">{tenantName}</td>
                    <td className="s8-cell-15">{seats >= 0 ? `+${seats}` : seats} seats</td> <td className="s8-cell-7"> <span className="s8-text-13" style={{ "--s8-background": status.tone === "active" ? "#dcfce7" : status.tone === "expired" ? "#fee2e2" : "#fef9c3", "--s8-color": status.tone === "active" ? "#166534" : status.tone === "expired" ? "#991b1b" : "#854d0e", }} > {status.label} </span> </td> <td className="s8-cell-11">{formatDateTime(item.transaction_date \vert{}\vert{} item.created_at)}</td> <td className="s8-cell-11">{formatDateTime(item.starts_at)}</td> <td className="s8-cell-11">{formatDateTime(item.ends_at)}</td> <td className="s8-cell-18">{status.tone === "expired" ? "Expired" : getRemainingDays(item.ends_at)}</td> <td className="s8-cell-17">{approverLabel}</td> <td className="s8-cell-19">{item.reason \vert{}\vert{} "License allocation"}</td> </tr> ); }) )} </tbody> </table> </div> </div> ); } ```  ---  ### 4. `app/components/account-setup/KycVerificationTab.jsx` ```jsx "use client";  import { useEffect, useMemo, useState } from "react"; import { resolveTenantNameFromRecord } from "@/app/components/account-setup/LicenseHistoryTab"; import RecordsToolbar from "@/app/components/billing/RecordsToolbar"; import { DEFAULT_DATE_FILTER, matchesDateFilter, dateFilterLabel, downloadRecords } from "@/lib/billingRecords";  function formatDateTime(value) { if (!value) return "—"; const d = new Date(value); if (Number.isNaN(d.getTime())) return "—"; return d.toLocaleString(); }  function formatKycApproverCell(item, viewerIsPrivileged) { const statusVal = String(item?.status \vert{}\vert{} "").toLowerCase(); if (!["approved", "verified"].includes(statusVal)) { return statusVal === "rejected" ? "Rejected" : "Pending approval"; } const roleRaw = String(item?.approved_by_role \vert{}\vert{} "").toLowerCase(); const deptLabel = item?.approved_by_department \vert{}\vert{} (roleRaw === "super_admin" ? "Super Admin" : roleRaw === "billing" \vert{}\vert{} roleRaw === "billing_admin" ? "Billing" : item?.approved_by_role \vert{}\vert{} "Billing"); if (!viewerIsPrivileged) return deptLabel; const name = item?.approved_by_name \vert{}\vert{} "Approved"; const userId = item?.approved_by_user_id \vert{}\vert{} item?.approved_by \vert{}\vert{} "—"; return `${name} · ID: ${userId} ·${deptLabel}`;
}

export default function KycVerificationTab({
  session,
  profile,
  tenants = [],
  selectedTenantScope = "",
  isSuperAdmin,
  isGlobalStaff,
  isAuditViewer,
  kycRecord,
  kycSubmissions = [],
  pendingKycCount = 0,
  kycLoading = false,
  statusFilterProp = "all",
  onLoadKyc,
  onReloadWorkspace,
  onNotify,
}) {
  const [kycTenantSearch, setKycTenantSearch] = useState("");
  const [kycTenantId, setKycTenantId] = useState(selectedTenantScope || profile?.tenant_id || "");
  const [legalName, setLegalName] = useState("");
  const [panNumber, setPanNumber] = useState("");
  const [gstin, setGstin] = useState("");
  const [kycFile, setKycFile] = useState(null);
  const [kycStatusFilter, setKycStatusFilter] = useState(statusFilterProp || "all");
  const [kycSearchQuery, setKycSearchQuery] = useState("");
  const [kycDateFilter, setKycDateFilter] = useState(DEFAULT_DATE_FILTER);
  const [kycPicked, setKycPicked] = useState([]);
  const [kycDlBusy, setKycDlBusy] = useState(false);
  const [kycDlProgress, setKycDlProgress] = useState("");
  const [kycSaving, setKycSaving] = useState(false);
  const [kycActionId, setKycActionId] = useState("");
  const [kycError, setKycError] = useState("");

  useEffect(() => {
    if (statusFilterProp) setKycStatusFilter(statusFilterProp);
  }, [statusFilterProp]);

  useEffect(() => {
    if (!isGlobalStaff && selectedTenantScope) setKycTenantId(selectedTenantScope);
    else if (!isGlobalStaff && profile?.tenant_id && !kycTenantId) setKycTenantId(profile.tenant_id);
  }, [isGlobalStaff, selectedTenantScope, profile?.tenant_id, kycTenantId]);

  useEffect(() => {
    if (!isGlobalStaff || kycTenantId) {
      setLegalName(kycRecord?.legal_name || "");
      setPanNumber(kycRecord?.pan_number || "");
      setGstin(kycRecord?.gstin || "");
    }
  }, [isGlobalStaff, kycTenantId, kycRecord]);

  const matchingTenantsForKyc = useMemo(() => {
    const q = kycTenantSearch.trim().toLowerCase();
    const list = Array.isArray(tenants) ? tenants : [];
    if (!q) return list;
    return list.filter((t) =>
      [t.name, t.id, t.pan_number].filter(Boolean).join(" ").toLowerCase().includes(q)
    );
  }, [tenants, kycTenantSearch]);

  const filteredKycSubmissions = useMemo(() => {
    const q = kycSearchQuery.trim().toLowerCase();
    return (kycSubmissions || []).filter((item) => {
      const st = String(item?.status || "pending").toLowerCase();
      if (kycStatusFilter === "pending" && !["pending", "submitted"].includes(st)) return false;
      if (kycStatusFilter === "approved" && !["approved", "verified"].includes(st)) return false;
      if (kycStatusFilter === "rejected" && st !== "rejected") return false;
      if (!matchesDateFilter(item?.transaction_date || item?.updated_at || item?.created_at, kycDateFilter)) return false;
      if (!q) return true;
      const tenantName = resolveTenantNameFromRecord(item, tenants);
      return [tenantName, item?.legal_name, item?.pan_number, item?.gstin, item?.approved_by_name, item?.approved_by_user_id, item?.approved_by_department]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [kycSubmissions, kycStatusFilter, kycSearchQuery, kycDateFilter, tenants]);

  const canDownloadKyc = isSuperAdmin || ["billing", "billing_admin"].includes(String(profile?.role || ""));
  const kycRowKey = (item) => String(item.id || item.tenant_id);

  async function runKycDownload(list, label = "") {
    setKycDlBusy(true);
    setKycDlProgress("Preparing…");
    try {
      const enriched = list.map((item) => ({ ...item, tenant_name: resolveTenantNameFromRecord(item, tenants) }));
      const r = await downloadRecords({
        kind: "kyc",
        items: enriched,
        tenants,
        filterLabel: label,
        onProgress: (d, n) => setKycDlProgress(`Preparing ${d} /${n}…`),
      });
      onNotify?.(
        r.ok
          ? `Downloaded ${r.count} KYC record(s)${r.failed ? ` (${r.failed} file(s) failed, see _notes.txt)` : ""}.`
          : r.error
      );
    } catch (e) {
      onNotify?.(`Download failed: ${e?.message \vert{}\vert{} "error"}`); } finally { setKycDlBusy(false); setKycDlProgress(""); } }  async function handleKycDecision(kycItem, decision) { if (!session?.access_token \vert{}\vert{} !kycItem) return; const targetId = kycItem.id \vert{}\vert{} kycItem.tenant_id; setKycActionId(targetId); setKycError(""); try { const res = await fetch("/api/kyc", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          id: kycItem.id,
          tenant_id: kycItem.tenant_id,
          status: decision === "approve" ? "approved" : "rejected",
          action: decision,
          notify_tenant: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || `Failed to ${decision} KYC.`; setKycError(msg); onNotify?.(msg); return; } onNotify?.(`KYC ${decision === "approve" ? "approved" : "rejected"} for ${resolveTenantNameFromRecord(kycItem, tenants)}.`); await onLoadKyc?.(); await onReloadWorkspace?.(); } finally { setKycActionId(""); } }  async function handleSaveKyc(e) { e.preventDefault(); if (!session?.access_token) return; const effectiveTenantId = isGlobalStaff ? kycTenantId : kycTenantId \vert{}\vert{} profile?.tenant_id \vert{}\vert{} ""; if (!effectiveTenantId) { setKycError("Please select or search a tenant before saving KYC details."); return; } setKycSaving(true); setKycError(""); try { const fd = new FormData(); fd.append("tenant_id", effectiveTenantId); fd.append("legal_name", legalName.trim()); fd.append("pan_number", panNumber.trim().toUpperCase()); fd.append("gstin", gstin.trim().toUpperCase()); if (isGlobalStaff) fd.append("entry_mode", "manual_reference_by_billing"); if (kycFile) fd.append("file", kycFile);  const res = await fetch("/api/kyc", { method: "POST", headers: { Authorization: `Bearer ${session.access_token}` },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || "Failed to save KYC details.";
        setKycError(msg);
        onNotify?.(msg);
        return;
      }
      setKycFile(null);
      if (isGlobalStaff) {
        setKycTenantId("");
        setKycTenantSearch("");
        setLegalName("");
        setPanNumber("");
        setGstin("");
      }
      onNotify?.("KYC details saved.");
      await onLoadKyc?.();
      await onReloadWorkspace?.();
    } finally {
      setKycSaving(false);
    }
  }

  return (
    <div className="s8-card-33">
      <div className="s8-bar-4">
        <div>
          <h3 className="s8-heading-8">KYC &amp; PAN Verification</h3>
          <p className="s8-text">
            {isAuditViewer
              ? "Review all-tenant KYC submissions, inspect uploaded PAN/documents, and approve or reject."
              : "Upload PAN card and billing KYC details for account compliance and receipts."}
          </p>
        </div>
      </div>

      {isAuditViewer && (
        <div className="s8-div-8">
          <div className="s8-bar-3">
            <strong className="s8-text-20">
              Tenant KYC Requests ({filteredKycSubmissions.length} of {kycSubmissions.length})
            </strong>
            <div className="s8-row-2">
              <input
                type="text"
                autoComplete="off"
                placeholder="Search tenant, PAN, approver..."
                value={kycSearchQuery}
                onChange={(e) => setKycSearchQuery(e.target.value)}
                className="s8-control-24"
              />
              <select value={kycStatusFilter} onChange={(e) => setKycStatusFilter(e.target.value)} className="s8-control-21">
                <option value="all">All ({kycSubmissions.length})</option>
                <option value="pending">Pending ({pendingKycCount})</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          {canDownloadKyc && (
            <RecordsToolbar
              filter={kycDateFilter}
              onFilter={setKycDateFilter}
              selectedCount={kycPicked.length}
              totalCount={filteredKycSubmissions.length}
              busy={kycDlBusy}
              progress={kycDlProgress}
              downloadLabel="Download ZIP"
              onDownload={() =>
                runKycDownload(
                  kycPicked.length
                    ? filteredKycSubmissions.filter((k) => kycPicked.includes(kycRowKey(k)))
                    : filteredKycSubmissions,
                  kycPicked.length ? "selected" : `${kycStatusFilter}_${dateFilterLabel(kycDateFilter)}`
                )
              }
            />
          )}

          <div className="s8-scroll">
            <table className="s8-table-2">
              <thead>
                <tr className="s8-thead-2">
                  {canDownloadKyc && (
                    <th className="s8-cell-7">
                      <input
                        type="checkbox"
                        aria-label="Select all shown"
                        checked={filteredKycSubmissions.length > 0 && kycPicked.length === filteredKycSubmissions.length}
                        onChange={(e) => setKycPicked(e.target.checked ? filteredKycSubmissions.map(kycRowKey) : [])}
                      />
                    </th>
                  )}
                  <th className="s8-cell-7">Tenant</th>
                  <th className="s8-cell-7">Transaction Date</th>
                  <th className="s8-cell-7">Legal Name</th>
                  <th className="s8-cell-7">PAN / GSTIN</th>
                  <th className="s8-cell-7">Document</th>
                  <th className="s8-cell-7">Status</th>
                  <th className="s8-cell-7">Approved By (Name, User ID &amp; Role)</th>
                  <th className="s8-cell-7">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredKycSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="s8-cell-14">No matching tenant KYC submissions found.</td>
                  </tr>
                ) : (
                  filteredKycSubmissions.map((item, i) => {
                    const statusVal = String(item.status || "pending").toLowerCase();
                    const isApproved = statusVal === "approved" || statusVal === "verified";
                    const isRejected = statusVal === "rejected";
                    const rowKey = item.id || item.tenant_id || i;
                    const isBusy = kycActionId === (item.id || item.tenant_id);
                    return (
                      <tr key={rowKey} className="s8-thead-5">
                        {canDownloadKyc && (
                          <td className="s8-cell-7">
                            <input
                              type="checkbox"
                              checked={kycPicked.includes(kycRowKey(item))}
                              onChange={(e) =>
                                setKycPicked((p) =>
                                  e.target.checked ? [...p, kycRowKey(item)] : p.filter((x) => x !== kycRowKey(item))
                                )
                              }
                            />
                          </td>
                        )}
                        <td className="s8-cell-15">{resolveTenantNameFromRecord(item, tenants)}</td>
                        <td className="s8-cell-11">{formatDateTime(item.transaction_date || item.updated_at || item.created_at)}</td>
                        <td className="s8-cell-7">{item.legal_name || "—"}</td>
                        <td className="s8-cell-11">
                          <div>PAN: {item.pan_number || "—"}</div>
                          {item.gstin && <div>GSTIN: {item.gstin}</div>}
                        </td>
                        <td className="s8-cell-11">
                          {item.document_url ? (
                            <a href={item.document_url} target="_blank" rel="noreferrer" className="s8-text-42">
                              {item.document_name || "View Document"}
                            </a>
                          ) : (
                            item.document_name || "No document"
                          )}
                        </td>
                        <td className="s8-cell-7">
                          <span
                            className="s8-text-13"
                            style={{
                              "--s8-background": isApproved ? "#dcfce7" : isRejected ? "#fee2e2" : "#fef9c3",
                              "--s8-color": isApproved ? "#166534" : isRejected ? "#991b1b" : "#854d0e",
                            }}
                          >
                            {statusVal}
                          </span>
                        </td>
                        <td className="s8-cell-17">{formatKycApproverCell(item, true)}</td>
                        <td className="s8-cell-7">
                          <div className="s8-row-16">
                            <button type="button" disabled={isBusy || isApproved} onClick={() => handleKycDecision(item, "approve")} className={`s8-btn-40${isApproved ? " s8-btn-40-on" : ""}`}> {isApproved ? "Approved" : "Approve"} </button> <button type="button" disabled={isBusy \vert{}\vert{} isRejected} onClick={() => handleKycDecision(item, "reject")} className={`s8-btn-41${isRejected ? " s8-btn-41-on" : ""}`}>
                              Reject
                            </button>
                            {canDownloadKyc && (
                              <button type="button" disabled={kycDlBusy} onClick={() => runKycDownload([item])} className="s8-btn-40">
                                Download
                              </button>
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
      )}

      {!isSuperAdmin && (
        <form onSubmit={handleSaveKyc} className="s8-form-3" style={isGlobalStaff ? { paddingTop: 14, borderTop: "1px solid #e2e8f0" } : undefined}>
          <div className="s8-grid-9">
            {isGlobalStaff && (
              <>
                <label className="s8-label-3">
                  Search Tenant
                  <input type="text" value={kycTenantSearch} onChange={(e) => setKycTenantSearch(e.target.value)} className="s8-control-25" />
                </label>
                <label className="s8-label-3">
                  Select Tenant *
                  <select value={kycTenantId} onChange={(e) => setKycTenantId(e.target.value)} required className="s8-control-26">
                    <option value="">{matchingTenantsForKyc.length > 0 ? "Select matching tenant" : "No matching tenant"}</option>
                    {matchingTenantsForKyc.map((t) => (
                      <option key={t.id} value={t.id}>{t.name || t.id}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <label className="s8-label-3">
              Account / Legal Name
              <input type="text" value={legalName} onChange={(e) => setLegalName(e.target.value)} className="s8-control-19" />
            </label>
            <label className="s8-label-3">
              PAN Card Number *
              <input type="text" value={panNumber} onChange={(e) => setPanNumber(e.target.value.toUpperCase())} required className="s8-control-19" />
            </label>
            <label className="s8-label-3">
              GSTIN (Optional)
              <input type="text" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} className="s8-control-19" />
            </label>
            <label className="s8-label-3">
              PAN Card / KYC Document
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setKycFile(e.target.files?.[0] || null)} className="s8-control-20" />
            </label>
          </div>
          <div className="s8-row-17">
            <button type="submit" disabled={kycSaving || kycLoading} className="s8-btn-28">
              {kycSaving ? "Saving KYC..." : isGlobalStaff ? "Add Reference KYC" : "Save KYC Details"}
            </button>
          </div>
        </form>
      )}
      {kycError && <div className="s8-card-25">{kycError}</div>}
    </div>
  );
}
