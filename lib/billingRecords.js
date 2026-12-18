import { buildZip } from "@/lib/zipBuilder";
import { buildReceiptPdfBytes } from "@/lib/pdfReceipt";

export const DEFAULT_DATE_FILTER = {
  mode: "all",
  date: "",
  from: "",
  to: "",
};

export function dateFilterLabel(filter = DEFAULT_DATE_FILTER) {
  if (!filter || filter.mode === "all") return "all";
  if (filter.mode === "today") return "today";
  if (filter.mode === "yesterday") return "yesterday";
  if (filter.mode === "day") return filter.date || "day";
  if (filter.mode === "range") return `${filter.from || "start"}_to_${filter.to || "end"}`;
  return "all";
}

export function matchesDateFilter(value, filter = DEFAULT_DATE_FILTER) {
  if (!filter || filter.mode === "all") return true;
  if (!value) return false;
  const ts = new Date(value).getTime();
  if (Number.isNaN(ts)) return false;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const endOfToday = startOfToday + 86400000 - 1;
  const startOfYesterday = startOfToday - 86400000;

  if (filter.mode === "today") return ts >= startOfToday && ts <= endOfToday;
  if (filter.mode === "yesterday") return ts >= startOfYesterday && ts < startOfToday;
  if (filter.mode === "day") {
    if (!filter.date) return true;
    const d = new Date(`${filter.date}T00:00:00`).getTime();
    return ts >= d && ts < d + 86400000;
  }
  if (filter.mode === "range") {
    if (filter.from) {
      const f = new Date(`${filter.from}T00:00:00`).getTime();
      if (ts < f) return false;
    }
    if (filter.to) {
      const t = new Date(`${filter.to}T23:59:59.999`).getTime();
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
  return `"${s.replace(/"/g, '""')}"`;
}

function toCsv(headers, rows) {
  const head = headers.map(csvCell).join(",");
  const body = rows.map((r) => r.map(csvCell).join(",")).join("\n");
  return `${head}\n${body}`;
}

function formatRemaining(endsAt) {
  if (!endsAt) return "—";
  const diffMs = new Date(endsAt).getTime() - Date.now();
  if (diffMs <= 0) return "Expired";
  return `${Math.ceil(diffMs / 86400000)} days left`;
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
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

export async function downloadRecords({
  kind,
  items = [],
  tenants = [],
  company = {},
  resolveApprover,
  filterLabel = "all",
  onProgress,
}) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) {
    return { ok: false, error: "No records to export." };
  }

  if (kind === "license") {
    const headers = [
      "Tenant",
      "Seats",
      "Validity Status",
      "Transaction Date",
      "Valid From",
      "Valid Till",
      "Remaining",
      "Approved By (ID, Name & Role)",
      "License / Receipt Details",
    ];
    const rows = list.map((item) => {
      const tenantName = resolveTenantName(item, tenants);
      const seats = Number(item.seat_count ?? item.seats_added ?? 0);
      const now = Date.now();
      const end = item.ends_at ? new Date(item.ends_at).getTime() : 0;
      const start = item.starts_at ? new Date(item.starts_at).getTime() : 0;
      const statusLabel = end && end < now ? "Expired" : start && start > now ? "Scheduled" : "Active";
      const approverLabel =
        typeof resolveApprover === "function"
          ? resolveApprover(item)
          : item.approved_by_display || item.approved_by_name || item.approved_by || "—";

      return [
        tenantName,
        seats >= 0 ? `+${seats}` : seats,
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
      `license-history_${sanitizeFolderName(filterLabel)}.csv`,
      new Blob([csv], { type: "text/csv;charset=utf-8" })
    );
    return { ok: true, count: list.length };
  }

  // Group KYC or Payments into ONE folder per Tenant Name
  const groups = new Map();
  for (const item of list) {
    const tenantName = resolveTenantName(item, tenants);
    const folder = sanitizeFolderName(tenantName);
    if (!groups.has(folder)) groups.set(folder, { tenantName, records: [] });
    groups.get(folder).records.push(item);
  }

  const zipFiles = [];
  const notes = [];
  let failed = 0;
  let done = 0;

  for (const [folder, group] of groups.entries()) {
    const { tenantName, records } = group;

    if (kind === "kyc") {
      const headers = [
        "Tenant",
        "Legal Name",
        "PAN",
        "GSTIN",
        "Transaction Date",
        "Status",
        "Document Name",
        "Approved By",
      ];
      const rows = records.map((r) => [
        tenantName,
        r.legal_name || "",
        r.pan_number || "",
        r.gstin || "",
        r.transaction_date || r.updated_at || r.created_at || "",
        r.status || "pending",
        r.document_name || "",
        r.approved_by_name || r.approved_by_department || r.approved_by || "",
      ]);
      zipFiles.push({
        name: `${folder}/${folder}_KYC.csv`,
        data: toCsv(headers, rows),
      });

      for (const r of records) {
        done += 1;
        onProgress?.(done, list.length);
        if (!r.document_url) continue;
        try {
          const bytes = await fetchFileBytes(r.document_url);
          const rawName = r.document_name || `${folder}_kyc_doc`;
          zipFiles.push({
            name: `${folder}/attachments/${sanitizeFolderName(rawName.replace(/\.[^.]+$/, ""))}${
              rawName.includes(".") ? rawName.slice(rawName.lastIndexOf(".")) : ""
            }`,
            data: bytes,
          });
        } catch (err) {
          failed += 1;
          notes.push(`KYC attachment failed for ${tenantName} (${r.id || ""}): ${err.message}`);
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
            notes.push(`Payment proof failed for ${tenantName} (${receiptNo}): ${err.message}`);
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
            name: `${folder}/receipts/${folder}_${sanitizeFolderName(receiptNo)}.pdf`,
            data: pdfBytes,
          });
        }
      }
    }
  }

  if (notes.length > 0) {
    zipFiles.push({ name: "_notes.txt", data: notes.join("\n") });
  }

  const blob = buildZip(zipFiles);
  triggerBlobDownload(
    `${kind}-export_${sanitizeFolderName(filterLabel)}.zip`,
    blob
  );
  return { ok: true, count: list.length, failed };
}
