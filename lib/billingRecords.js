// Shared helpers for the Billing / Super Admin pages (KYC, Payments & license approvals, License history):
// date filters, file naming, CSV, designed receipt, PDF receipt, and ZIP download.
import { buildZip } from "@/lib/zipBuilder";
import { csvCell, localDateTime } from "@/lib/campaignCsv";
import { buildReceiptPdfBytes, triggerPdfDownload } from "@/lib/pdfReceipt";
import { cleanApproverDisplay, formatApprover } from "@/lib/approverLabel";
import { BRAND } from "@/lib/brand";
import { LOGO_JPEG_B64 } from "@/lib/brandLogoPdf";

// ---------- date filter (all / today / yesterday / one day / range), in the viewer's own time zone ----------
export const DEFAULT_DATE_FILTER = { mode: "all", day: "", from: "", to: "" };

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayStart = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
};

export function dateFilterBounds(f) {
  const now = new Date();
  const today = startOfDay(now);
  const DAY = 86400000;
  if (!f || f.mode === "all") return { from: null, to: null };
  if (f.mode === "today") return { from: today, to: today + DAY - 1 };
  if (f.mode === "yesterday") return { from: today - DAY, to: today - 1 };
  if (f.mode === "day" && f.day) return { from: dayStart(f.day), to: dayStart(f.day) + DAY - 1 };
  if (f.mode === "range") {
    return { from: f.from ? dayStart(f.from) : null, to: f.to ? dayStart(f.to) + DAY - 1 : null };
  }
  return { from: null, to: null };
}

export function matchesDateFilter(value, f) {
  const { from, to } = dateFilterBounds(f);
  if (from === null && to === null) return true;
  const t = value ? new Date(value).getTime() : NaN;
  if (Number.isNaN(t)) return false;
  return (from === null || t >= from) && (to === null || t <= to);
}

export function dateFilterLabel(f) {
  if (!f || f.mode === "all") return "all dates";
  if (f.mode === "today") return `today (${ymd(new Date())})`;
  if (f.mode === "yesterday") return "yesterday";
  if (f.mode === "day") return f.day || "one day";
  return `${f.from || "start"} to ${f.to || "now"}`;
}

// ISO bounds for the server (used by the super admin delete panel)
export function isoBounds(f) {
  const { from, to } = dateFilterBounds(f);
  return {
    from: from === null ? "" : new Date(from).toISOString(),
    to: to === null ? "" : new Date(to).toISOString(),
  };
}

// ---------- names ----------
export const safeName = (s, max = 60) =>
  String(s || "")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, max);

const extOf = (name, type) => {
  const m = /\.([A-Za-z0-9]{1,6})$/.exec(String(name || ""));
  if (m) return m[1].toLowerCase();
  const t = String(type || "").toLowerCase();
  if (t.includes("pdf")) return "pdf";
  if (t.includes("png")) return "png";
  if (t.includes("jpeg") || t.includes("jpg")) return "jpg";
  if (t.includes("webp")) return "webp";
  return "bin";
};

export const fullAddress = (t) =>
  [t?.billing_address, t?.billing_city, t?.billing_state, t?.billing_pincode].filter(Boolean).join(", ");
const tenantOf = (tenants, id) => (tenants || []).find((t) => String(t.id) === String(id)) || {};

export const customerIdOf = (tenant, tenantId) =>
  tenant?.tenant_code
    ? `CUST-${safeName(tenant.tenant_code, 20)}`
    : `CUST-${String(tenantId || "").replace(/-/g, "").slice(0, 8).toUpperCase()}`;

function remainingText(endsAt, isExpired = false) {
  if (isExpired) return "Expired";
  if (!endsAt) return "—";
  const diffMs = new Date(endsAt).getTime() - Date.now();
  if (Number.isNaN(diffMs)) return "—";
  if (diffMs <= 0) return "Expired";
  return `${Math.ceil(diffMs / 86400000)} days left`;
}

function defaultApproverLabel(item) {
  const explicit = cleanApproverDisplay(item?.approved_by_display || item?.metadata?.approved_by_display);
  const name = String(item?.approved_by_name || "").trim();
  const role = String(item?.approved_by_role || item?.approver_role || "").trim();
  if (name) return formatApprover({ name, role });
  return explicit || formatApprover({ role }) || "—";
}

// ---------- one normalised view of each record type ----------
export function describeRecord(kind, item, tenants) {
  const tenant = tenantOf(tenants, item.tenant_id);
  const customerId = customerIdOf(tenant, item.tenant_id);
  const tenantName = item.tenant_name || tenant.name || item.legal_name || "Tenant";
  const tenantSlug = safeName(tenantName, 45) || "Tenant";

  if (kind === "kyc") {
    const ref = `KYC-${String(item.id || item.tenant_id || "").replace(/-/g, "").slice(0, 8).toUpperCase()}`;
    const users = Number(tenant.max_licenses ?? 0);
    const status = String(item.status || "pending").toLowerCase();
    return {
      kind,
      item,
      tenant,
      customerId,
      tenantName,
      tenantSlug,
      reference: ref,
      users,
      status,
      statusGroup: ["approved", "verified"].includes(status)
        ? "completed"
        : status === "rejected"
        ? "rejected"
        : "pending",
      when: item.transaction_date || item.updated_at || item.created_at,
      file: item.document_url
        ? { url: item.document_url, name: item.document_name, type: item.document_type }
        : null,
      prefix: `${tenantSlug}_${ref}_${users}users`,
    };
  }

  if (kind === "payment") {
    const billed = { ...tenant, ...item.billing }; // from the API, so it works without the tenant list
    const ref =
      item.tracking_id ||
      item.receipt_number ||
      item.metadata?.receipt_number ||
      String(item.id || "").slice(0, 8);
    const months = Math.max(1, Math.round(Number(item.duration_days || 30) / 30));
    const status = String(item.status || "pending").toLowerCase();
    const url = item.proof_url || item.metadata?.proof_url || "";
    return {
      kind,
      item,
      tenant: billed,
      customerId,
      tenantName,
      tenantSlug,
      reference: ref,
      users: Number(item.seats_added || 0),
      months,
      status,
      statusGroup: status === "paid" ? "completed" : status === "rejected" ? "rejected" : "pending",
      when: item.transaction_date || item.paid_at || item.created_at,
      file: url
        ? {
            url,
            name: item.proof_name || item.metadata?.proof_name,
            type: item.proof_type || item.metadata?.proof_type,
          }
        : null,
      prefix: `${tenantSlug}_${safeName(ref, 40)}_${Number(item.seats_added || 0)}users_${months}m`,
    };
  }

  // license period
  const ref = `LIC-${String(item.id || "").replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const ends = item.ends_at ? new Date(item.ends_at).getTime() : null;
  const status = ends && ends < Date.now() ? "expired" : "active";
  const seats = Number(item.seat_count ?? item.seats_added ?? 0);
  return {
    kind,
    item,
    tenant,
    customerId,
    tenantName,
    tenantSlug,
    reference: ref,
    users: seats,
    status,
    statusGroup: status === "active" ? "completed" : "rejected",
    when: item.transaction_date || item.starts_at || item.created_at,
    file: null,
    prefix: `${tenantSlug}_${ref}_${seats}users`,
  };
}

// ---------- CSV ----------
const rupees = (paise) => (Number(paise || 0) / 100).toFixed(2);
const dt = (v) => (v ? localDateTime(v) : "");

const COLUMNS = {
  kyc: [
    ["Customer / Tenant", (d) => d.tenantName],
    ["KYC Reference", (d) => d.reference],
    ["Legal Name", (d) => d.item.legal_name],
    ["PAN", (d) => d.item.pan_number],
    ["GSTIN", (d) => d.item.gstin],
    ["Licensed Users", (d) => d.users],
    ["Status", (d) => d.status],
    ["Transaction / Updated At", (d) => dt(d.when)],
    ["Rejection Reason", (d) => d.item.rejection_reason],
    ["Approved By", (d) => (d.item.approved_by_name ? formatApprover({ name: d.item.approved_by_name, role: d.item.approved_by_role }) : "")],
    ["Approver Department", (d) => d.item.approved_by_department],
    ["Billing Email", (d) => d.tenant.billing_email],
    ["Billing Phone", (d) => d.tenant.billing_phone],
    ["Billing Address", (d) => fullAddress(d.tenant)],
    ["Billing State", (d) => d.tenant.billing_state],
    ["Business Type", (d) => d.tenant.business_type],
    ["Document File Name", (d) => d.item.document_name],
    ["Document Type", (d) => d.item.document_type],
  ],
  payment: [
    ["Customer / Tenant", (d) => d.tenantName],
    ["Reference / Receipt ID", (d) => d.reference],
    ["Legal Name", (d) => d.tenant.legal_name],
    ["Status", (d) => (d.status === "paid" ? "completed (paid)" : d.status)],
    ["Users Added", (d) => d.users],
    ["Duration (months)", (d) => d.months],
    ["Duration (days)", (d) => d.item.duration_days],
    ["Amount Paid (INR)", (d) => rupees(d.item.amount)],
    ["Coupon Code", (d) => d.item.metadata?.coupon?.code],
    ["Coupon Discount (INR)", (d) => (d.item.metadata?.coupon ? Number(d.item.metadata.coupon.discount_paise || 0) / 100 : "")],
    ["Payment Mode", (d) => d.item.gateway],
    ["UTR / Transaction ID", (d) => d.item.metadata?.reference_note || d.item.gateway_payment_id],
    ["Transaction Date", (d) => dt(d.item.transaction_date || d.item.paid_at || d.item.created_at)],
    ["Request Received (Date & Time)", (d) => dt(d.item.created_at)],
    ["Approved / Paid At", (d) => dt(d.item.paid_at)],
    ["Licence Start Date", (d) => dt(d.item.metadata?.license_starts_at || d.item.license_starts_at)],
    ["Declined Reason", (d) => d.item.rejection_reason || d.item.metadata?.rejection_reason],
    ["Declined At", (d) => dt(d.item.rejected_at || d.item.metadata?.rejected_at)],
    ["Approved / Rejected By", (d) => cleanApproverDisplay(d.item.approved_by_display || d.item.metadata?.approved_by_display || d.item.rejected_by_display || d.item.metadata?.rejected_by_display)],
    ["PAN", (d) => d.item.pan_number || d.item.metadata?.pan_number],
    ["GSTIN", (d) => d.item.gstin || d.item.metadata?.gstin],
    ["Billing Email", (d) => d.tenant.billing_email],
    ["Billing Phone", (d) => d.tenant.billing_phone],
    ["Billing Address", (d) => fullAddress(d.tenant)],
    ["Attachment File Name", (d) => d.item.proof_name || d.item.metadata?.proof_name],
    ["Transaction ID (internal)", (d) => d.item.id],
  ],
  license: [
    ["Customer / Tenant", (d) => d.tenantName],
    ["License Reference", (d) => d.reference],
    ["Seats (Users)", (d) => d.users],
    ["Validity Status", (d) => d.status],
    ["Transaction Date", (d) => dt(d.item.transaction_date || d.item.created_at)],
    ["Valid From", (d) => dt(d.item.starts_at)],
    ["Valid Till", (d) => dt(d.item.ends_at)],
    ["Remaining", (d) => remainingText(d.item.ends_at, d.status === "expired")],
    ["Approved By (Name & Role)", (d) => d._approverLabel || defaultApproverLabel(d.item)],
    ["Reason / Receipt Details", (d) => d.item.reason],
    ["Recorded At", (d) => dt(d.item.created_at)],
  ],
};

export function recordsToCsv(kind, descs) {
  const cols = COLUMNS[kind];
  const head = cols.map(([h]) => csvCell(h, true)).join(",");
  const rows = descs.map((d) => cols.map(([, f]) => csvCell(f(d) ?? "", false)).join(","));
  return "\uFEFF" + [head, ...rows].join("\r\n") + "\r\n";
}

// ---------- designed receipt (self-contained HTML; open it and Print / Save as PDF) ----------
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export function amountInWords(n) {
  n = Math.round(Number(n) || 0);
  if (n === 0) return "Zero Rupees Only";
  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (x) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? " " + ones[x % 10] : ""}`);
  const three = (x) =>
    x >= 100 ? `${ones[Math.floor(x / 100)]} Hundred${x % 100 ? " " + two(x % 100) : ""}` : two(x);
  const out = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thou = Math.floor(n / 1000);
  n %= 1000;
  if (crore) out.push(`${three(crore)} Crore`);
  if (lakh) out.push(`${two(lakh)} Lakh`);
  if (thou) out.push(`${two(thou)} Thousand`);
  if (n) out.push(three(n));
  return `${out.join(" ")} Rupees Only`;
}

// Coupon used on a payment (saved in transaction metadata when it was submitted).
export function couponOf(tx) {
  const c = tx?.metadata?.coupon;
  if (!c || !c.code) return null;
  const discount = Number(c.discount_paise || 0) / 100;
  const list = Number(c.list_price_paise || 0) / 100 || Number(tx.amount || 0) / 100 + discount;
  return { code: c.code, label: c.label || "", discount, list, capped: Boolean(c.capped) };
}

export function receiptHtml(desc, company = {}) {
  const tx = desc.item;
  const t = desc.tenant || {};
  const paid = tx.status === "paid";
  const total = Number(tx.amount || 0) / 100;
  const cp = couponOf(tx);
  const perUser = desc.users && desc.months ? Math.round((cp ? cp.list : total) / desc.users / desc.months) : 0;
  const start = tx.metadata?.license_starts_at || tx.paid_at || tx.created_at;
  const end = start ? new Date(new Date(start).getTime() + Number(tx.duration_days || 0) * 86400000) : null;
  const row = (k, v) => (v ? `<tr><td class="k">${esc(k)}</td><td>${esc(v)}</td></tr>` : "");
  const utr = tx.metadata?.reference_note || tx.gateway_payment_id || "";
  const gstin = tx.gstin || tx.metadata?.gstin || t.gstin || "";
  const pan = tx.pan_number || tx.metadata?.pan_number || t.pan_number || "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Receipt ${esc(desc.reference)}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#eef2f7;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a}
.page{max-width:820px;margin:24px auto;background:#fff;border-radius:14px;box-shadow:0 8px 30px rgba(15,23,42,.12);overflow:hidden}
.top{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;padding:28px 32px;background:linear-gradient(135deg,#1e3a8a,#4f46e5);color:#fff}
.top h1{margin:0;font-size:22px}.top small{opacity:.85}
.logo{display:inline-block;background:#fff;border-radius:10px;padding:8px 12px;margin-bottom:10px}.logo img{display:block;height:40px;width:auto}
.badge{display:inline-block;padding:8px 18px;border-radius:999px;font-weight:800;letter-spacing:.08em;font-size:15px;background:${paid ? "#16a34a" : "#d97706"};color:#fff;border:2px solid rgba(255,255,255,.7)}
.body{padding:26px 32px}.meta{display:flex;gap:28px;flex-wrap:wrap;margin-bottom:20px}.meta div span{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#64748b}
.meta div b{font-size:15px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}.card{border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px}
.card h3{margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:#475569}
table{width:100%;border-collapse:collapse}td{padding:4px 0;vertical-align:top}td.k{color:#64748b;width:42%}
.amt{margin-top:18px;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden}.amt table td,.amt table th{padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:left}
.amt th{background:#f8fafc;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#475569}.r{text-align:right!important}
.total td{font-size:17px;font-weight:800;background:#f0fdf4;color:#166534;border-bottom:0}
.words{margin-top:10px;color:#475569;font-style:italic}.foot{padding:16px 32px 26px;color:#64748b;font-size:12px;border-top:1px dashed #cbd5e1;margin:0 32px}
.btn{display:block;margin:0 auto 24px;padding:10px 22px;border:0;border-radius:8px;background:#1e3a8a;color:#fff;font-size:14px;cursor:pointer}
@media(max-width:640px){.grid{grid-template-columns:1fr}.top{flex-direction:column}}
@media print{body{background:#fff}.page{box-shadow:none;margin:0;border-radius:0}.btn{display:none}}
</style></head><body>
<div class="page">
 <div class="top"><div>${company.logoPlaces?.receipt === false ? "" : `<div class="logo"><img src="data:image/jpeg;base64,${LOGO_JPEG_B64}" alt="${esc(BRAND.product)}"></div>`}<h1>${esc(company.name || "Payment Receipt")}</h1><small>${esc(company.website || "")}</small><br><small>Payment Receipt</small></div>
  <div style="text-align:right"><div class="badge">${paid ? "PAID · PAYMENT COMPLETED" : esc(String(tx.status || "pending").toUpperCase())}</div></div></div>
 <div class="body">
  <div class="meta">
   <div><span>Receipt No.</span><b>${esc(desc.reference)}</b></div>
   <div><span>Customer</span><b>${esc(desc.tenantName)}</b></div>
   <div><span>Payment date</span><b>${esc(dt(tx.transaction_date || tx.paid_at || tx.created_at))}</b></div>
   <div><span>Payment mode</span><b>${esc(String(tx.gateway || "").replace(/_/g, " ").toUpperCase())}</b></div>
  </div>
  <div class="grid">
   <div class="card"><h3>Received by (service provider)</h3><table>
    ${row("Name", company.name)}${row("Proprietor", company.proprietor)}${row("Address", company.address)}${row("GSTIN", company.gstin)}${row("PAN", company.pan)}${row("Email", company.email)}${row("Phone", company.phone)}
   </table></div>
   <div class="card"><h3>Customer details</h3><table>
    ${row("Customer", desc.tenantName)}${row("Legal name", t.legal_name)}${row("PAN", pan)}${row("GSTIN", gstin)}${row("Contact person", t.billing_contact_name)}${row("Email", t.billing_email)}${row("Phone", t.billing_phone)}${row("Address", fullAddress(t))}
   </table></div>
  </div>
  <div class="grid" style="margin-top:18px">
   <div class="card"><h3>License details</h3><table>
    ${row("Users (seats) added", String(desc.users))}${row("Duration", `${desc.months} month(s) / ${tx.duration_days} days`)}${row("Valid from", paid ? dt(start) : "")}${row("Valid till", paid && end ? dt(end) : "")}${row("Plan", tx.plan_code)}
   </table></div>
   <div class="card"><h3>Payment details</h3><table>
    ${row("Coupon applied", cp ? `${cp.code} (saved ${inr(cp.discount)})` : "")}${row("UTR / Transaction ID", utr)}${row("Request received", dt(tx.created_at))}${row("Approved / paid", dt(tx.paid_at))}${row("Approved by", (defaultApproverLabel(tx) === "—" ? "" : defaultApproverLabel(tx)))}${row("Status", paid ? "Completed - Paid" : tx.status)}
   </table></div>
  </div>
  <div class="amt"><table>
   <tr><th>Description</th><th class="r">Users</th><th class="r">Months</th><th class="r">Rate / user / month</th><th class="r">Amount</th></tr>
   <tr><td>CallLead licence</td><td class="r">${esc(desc.users)}</td><td class="r">${esc(desc.months)}</td><td class="r">${inr(perUser)}</td><td class="r">${inr(cp ? cp.list : total)}</td></tr>
   ${cp ? `<tr><td colspan="4">Coupon discount - <b>${esc(cp.code)}</b>${cp.label ? ` (${esc(cp.label)})` : ""}${cp.capped ? " - maximum discount applied" : ""}</td><td class="r" style="color:#166534">- ${inr(cp.discount)}</td></tr>` : ""}
   <tr class="total"><td colspan="4">${paid ? "Total amount paid" : "Total amount"} <small>(non-GST receipt)</small></td><td class="r">${inr(total)}</td></tr>
  </table></div>
  <div class="words">${esc(amountInWords(total))}</div>
  ${paid ? `<p style="margin:14px 0 0"><span style="color:#64748b">Approved by:</span> <b>${esc((defaultApproverLabel(tx) === "—" ? "" : defaultApproverLabel(tx)) || "-")}</b></p>` : ""}
 </div>
 <p class="foot">This is a computer-generated receipt and does not need a signature. Keep it for your records.</p>
 <button class="btn" onclick="window.print()">Print / Save as PDF</button>
</div></body></html>`;
}

// Same data as receiptHtml(), shaped for the PDF renderer in lib/pdfReceipt.js.
export function receiptPdfModel(desc, company = {}) {
  const tx = desc.item || {};
  const t = desc.tenant || {};
  const meta = tx.metadata || {};
  const paid = tx.status === "paid";
  const total = Number(tx.amount || 0) / 100;
  const cp = couponOf(tx);
  const perUser = desc.users && desc.months ? Math.round((cp ? cp.list : total) / desc.users / desc.months) : 0;
  const start = tx.metadata?.license_starts_at || tx.paid_at || tx.created_at;
  const end = start ? new Date(new Date(start).getTime() + Number(tx.duration_days || 0) * 86400000) : null;
  const rows = (list) => list.filter(([, v]) => v);
  const approverText = defaultApproverLabel(tx);
  const approver = approverText === "—" ? "" : approverText;
  const gstin = tx.gstin || meta.gstin || t.gstin || "";
  const pan = tx.pan_number || meta.pan_number || t.pan_number || "";
  return {
    company,
    reference: desc.reference,
    tenantName: desc.tenantName,
    paymentDate: dt(tx.transaction_date || tx.paid_at || tx.created_at),
    paymentMode: tx.gateway || "",
    paid,
    statusLabel: paid ? "PAID - PAYMENT COMPLETED" : String(tx.status || "pending").toUpperCase(),
    providerRows: rows([
      ["Name", company.name],
      ["Proprietor", company.proprietor],
      ["Address", company.address],
      ["GSTIN", company.gstin],
      ["PAN", company.pan],
      ["Email", company.email],
      ["Phone", company.phone],
    ]),
    customerRows: rows([
      ["Customer", desc.tenantName],
      ["Legal name", t.legal_name],
      ["PAN", pan],
      ["GSTIN", gstin],
      ["Contact person", t.billing_contact_name],
      ["Email", t.billing_email],
      ["Phone", t.billing_phone],
      ["Address", fullAddress(t)],
    ]),
    licenseRows: rows([
      ["Users (seats) added", String(desc.users ?? "")],
      ["Duration", `${desc.months} month(s) / ${tx.duration_days} days`],
      ["Valid from", paid ? dt(start) : ""],
      ["Valid till", paid && end ? dt(end) : ""],
      ["Plan", tx.plan_code],
    ]),
    paymentRows: rows([
      ["Coupon applied", cp ? `${cp.code} (saved Rs. ${cp.discount.toLocaleString("en-IN")})` : ""],
      ["UTR / Transaction ID", meta.reference_note || tx.gateway_payment_id || ""],
      ["Request received", dt(tx.created_at)],
      ["Approved / paid", dt(tx.paid_at)],
      ["Approved by", approver],
      ["Status", paid ? "Completed - Paid" : tx.status],
    ]),
    approvedBy: approver,
    users: desc.users,
    months: desc.months,
    ratePerUser: perUser,
    listPrice: cp ? cp.list : 0,
    couponCode: cp ? cp.code : "",
    couponLabel: cp ? cp.label : "",
    couponCapped: cp ? cp.capped : false,
    couponDiscount: cp ? cp.discount : 0,
    total,
    totalWords: amountInWords(total),
  };
}

function descToPdfBytes(desc, company = {}) {
  return buildReceiptPdfBytes(receiptPdfModel(desc, company));
}

// ---------- download (single customer or many) ----------
async function fetchBytes(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * kind: "kyc" | "payment" | "license"
 * - "license" -> single CSV with Remaining + Approved By (Name & Role)
 * - "kyc" | "payment" -> ZIP grouped by Tenant Name folder (with per-tenant CSV, attachments, and paid PDF receipts)
 */
export async function downloadRecords({
  kind,
  items,
  tenants = [],
  company = {},
  resolveApprover,
  filterLabel = "",
  onProgress,
}) {
  const descs = (items || []).map((it) => {
    const d = describeRecord(kind, it, tenants);
    if (kind === "license") {
      d._approverLabel = typeof resolveApprover === "function" ? resolveApprover(it) : defaultApproverLabel(it);
    }
    return d;
  });
  if (!descs.length) return { ok: false, error: "No records to download." };
  const today = ymd(new Date());

  if (kind === "license") {
    saveBlob(
      new Blob([recordsToCsv(kind, descs)], { type: "text/csv;charset=utf-8;" }),
      `CallLead-license-history_${descs.length}-records_${today}.csv`
    );
    return { ok: true, count: descs.length, files: 0, failed: 0 };
  }

  // Group records by Tenant Name folder
  const groups = new Map();
  for (const d of descs) {
    if (!groups.has(d.tenantSlug)) groups.set(d.tenantSlug, []);
    groups.get(d.tenantSlug).push(d);
  }

  const files = [];
  const problems = [];
  let done = 0;
  let attached = 0;
  const singleGroup = groups.size === 1 && descs.length === 1;

  for (const [folder, groupDescs] of groups.entries()) {
    const dir = singleGroup ? "" : `${folder}/`;
    files.push({
      name: `${dir}${folder}_${kind === "kyc" ? "KYC" : "Payments"}.csv`,
      data: recordsToCsv(kind, groupDescs),
    });

    for (const d of groupDescs) {
      if (kind === "payment" && d.status === "paid") {
        files.push({
          name: `${dir}receipts/${d.prefix}_receipt.pdf`,
          data: descToPdfBytes(d, company),
        });
      }
      if (d.file?.url) {
        try {
          const bytes = await fetchBytes(d.file.url);
          files.push({
            name: `${dir}attachments/${d.prefix}_attachment.${extOf(d.file.name, d.file.type)}`,
            data: bytes,
          });
          attached += 1;
        } catch (e) {
          problems.push(`${d.prefix}: attachment "${d.file.name || ""}" could not be downloaded (${e.message}).`);
        }
      } else {
        problems.push(`${d.prefix}: no file was uploaded by the customer.`);
      }
      done += 1;
      onProgress?.(done, descs.length);
    }
  }

  if (!singleGroup) files.unshift({ name: "ALL-RECORDS.csv", data: recordsToCsv(kind, descs) });
  if (problems.length) {
    files.push({ name: `${singleGroup ? "" : "_"}notes.txt`, data: problems.join("\r\n") + "\r\n" });
  }

  const zipName = singleGroup
    ? `${descs[0].prefix}.zip`
    : `CallLead-${kind === "kyc" ? "KYC" : "payments"}-export_${descs.length}-records_${today}${
        filterLabel ? "_" + safeName(filterLabel, 30) : ""
      }.zip`;
  saveBlob(buildZip(files), zipName);
  return {
    ok: true,
    count: descs.length,
    files: attached,
    failed: problems.filter((p) => /could not be downloaded/.test(p)).length,
  };
}

export function downloadReceiptHtml(desc, company) {
  saveBlob(
    new Blob([receiptHtml(desc, company)], { type: "text/html;charset=utf-8" }),
    `${desc.prefix}_receipt.html`
  );
}

// Opens the designed HTML receipt in a new tab (the "View receipt" button).
export function viewReceipt(desc, company) {
  const url = URL.createObjectURL(new Blob([receiptHtml(desc, company)], { type: "text/html;charset=utf-8" }));
  const win = window.open(url, "_blank");
  if (!win) saveBlob(new Blob([receiptHtml(desc, company)], { type: "text/html;charset=utf-8" }), `${desc.prefix}_receipt.html`);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function downloadReceiptPdf(desc, company) {
  triggerPdfDownload(`${desc.prefix}_receipt.pdf`, descToPdfBytes(desc, company));
}
