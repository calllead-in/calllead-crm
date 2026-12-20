// Dependency-free PDF receipt that mirrors the designed HTML receipt
// (receiptHtml() in billingRecords.js): gradient header + status badge,
// meta strip, four detail cards, amount table, amount in words, footer.
import { LOGO_JPEG_B64, LOGO_JPEG_W, LOGO_JPEG_H } from "@/lib/brandLogoPdf";

// Uses the built-in Helvetica fonts, so the rupee sign is written as "Rs.".

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 36;

// Helvetica / Helvetica-Bold advance widths for ASCII 32..126 (1000 units/em).
const W_REG = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
  278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500,
  334, 260, 334, 584,
];
const W_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975,
  722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
  333, 278, 333, 584, 556, 333,
  556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500,
  389, 280, 389, 584,
];

const clean = (text) => String(text ?? "").replace(/[^\x20-\x7E]/g, "-");

function pdfEscape(text) {
  return clean(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function textWidth(text, size, bold = false) {
  const table = bold ? W_BOLD : W_REG;
  let w = 0;
  for (const ch of clean(text)) w += table[ch.charCodeAt(0) - 32] ?? 556;
  return (w * size) / 1000;
}

// Word-wrap to a max width; very long tokens (UTR, e-mail) are split by character.
function wrap(text, size, maxW, bold = false) {
  const words = clean(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  const push = () => {
    if (cur) lines.push(cur);
    cur = "";
  };
  for (const word of words) {
    if (textWidth(word, size, bold) > maxW) {
      push();
      let chunk = "";
      for (const ch of word) {
        if (textWidth(chunk + ch, size, bold) > maxW) {
          lines.push(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      cur = chunk;
      continue;
    }
    const next = cur ? `${cur} ${word}` : word;
    if (textWidth(next, size, bold) <= maxW) cur = next;
    else {
      push();
      cur = word;
    }
  }
  push();
  return lines.length ? lines : [""];
}

const hex = (h) => {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(" ");
};
const num = (n) => Number(n).toFixed(2);

class Page {
  constructor() {
    this.ops = [];
  }
  // y is measured from the TOP of the page, like the HTML layout.
  fillRect(x, top, w, h, color) {
    this.ops.push(`${hex(color)} rg`, `${num(x)} ${num(PAGE_H - top - h)} ${num(w)} ${num(h)} re f`);
  }
  // Draws the embedded JPEG (XObject /Im1) with its top-left corner at (x, top).
  image(x, top, w, h) {
    this.ops.push("q", `${num(w)} 0 0 ${num(h)} ${num(x)} ${num(PAGE_H - top - h)} cm`, "/Im1 Do", "Q");
  }
  strokeRect(x, top, w, h, color, lw = 0.8) {
    this.ops.push(`${hex(color)} RG`, `${lw} w`, `${num(x)} ${num(PAGE_H - top - h)} ${num(w)} ${num(h)} re S`);
  }
  roundPath(x, top, w, h, r) {
    const y = PAGE_H - top - h;
    const k = 0.5523 * r;
    return [
      `${num(x + r)} ${num(y)} m`,
      `${num(x + w - r)} ${num(y)} l`,
      `${num(x + w - r + k)} ${num(y)} ${num(x + w)} ${num(y + r - k)} ${num(x + w)} ${num(y + r)} c`,
      `${num(x + w)} ${num(y + h - r)} l`,
      `${num(x + w)} ${num(y + h - r + k)} ${num(x + w - r + k)} ${num(y + h)} ${num(x + w - r)} ${num(y + h)} c`,
      `${num(x + r)} ${num(y + h)} l`,
      `${num(x + r - k)} ${num(y + h)} ${num(x)} ${num(y + h - r + k)} ${num(x)} ${num(y + h - r)} c`,
      `${num(x)} ${num(y + r)} l`,
      `${num(x)} ${num(y + r - k)} ${num(x + r - k)} ${num(y)} ${num(x + r)} ${num(y)} c`,
      "h",
    ];
  }
  fillRound(x, top, w, h, r, color) {
    this.ops.push(`${hex(color)} rg`, ...this.roundPath(x, top, w, h, r), "f");
  }
  strokeRound(x, top, w, h, r, color, lw = 0.8) {
    this.ops.push(`${hex(color)} RG`, `${lw} w`, ...this.roundPath(x, top, w, h, r), "S");
  }
  line(x1, top, x2, color, lw = 0.6, dash = null) {
    const y = num(PAGE_H - top);
    this.ops.push(
      `${hex(color)} RG`,
      `${lw} w`,
      dash ? `[${dash[0]} ${dash[1]}] 0 d` : "[] 0 d",
      `${num(x1)} ${y} m ${num(x2)} ${y} l S`,
      "[] 0 d"
    );
  }
  // baseline `top` from the page top; align: l | r | c (x is the anchor)
  text(str, x, top, { size = 10, bold = false, color = "#0f172a", align = "l", italic = false } = {}) {
    const w = textWidth(str, size, bold);
    const px = align === "r" ? x - w : align === "c" ? x - w / 2 : x;
    const font = bold ? "/F2" : italic ? "/F3" : "/F1";
    this.ops.push(
      "BT",
      `${hex(color)} rg`,
      `${font} ${size} Tf`,
      `${num(px)} ${num(PAGE_H - top)} Td`,
      `(${pdfEscape(str)}) Tj`,
      "ET"
    );
  }
}

const rs = (n) =>
  `Rs. ${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/**
 * model = {
 *   company, reference, tenantName, paymentDate, paymentMode, paid, statusLabel,
 *   providerRows, customerRows, licenseRows, paymentRows   // [[label, value], ...]
 *   users, months, ratePerUser, total, totalWords
 * }
 */
export function buildReceiptPdfBytes(model = {}) {
  const {
    company = {},
    reference = "",
    tenantName = "",
    paymentDate = "",
    paymentMode = "",
    paid = true,
    statusLabel = "PAID - PAYMENT COMPLETED",
    providerRows = [],
    customerRows = [],
    licenseRows = [],
    paymentRows = [],
    users = 0,
    months = 0,
    ratePerUser = 0,
    total = 0,
    listPrice = 0,
    couponCode = "",
    couponLabel = "",
    couponCapped = false,
    couponDiscount = 0,
    totalWords = "",
    approvedBy = "",
  } = model;

  const p = new Page();
  const contentW = PAGE_W - MARGIN * 2;

  // ---- header band (gradient #1e3a8a -> #4f46e5) ----
  const bandH = 110;
  const strips = 48;
  const c1 = [0x1e, 0x3a, 0x8a];
  const c2 = [0x4f, 0x46, 0xe5];
  for (let i = 0; i < strips; i += 1) {
    const t = i / (strips - 1);
    const col = c1.map((v, k) => Math.round(v + (c2[k] - v) * t));
    const h = `#${col.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    p.fillRect((PAGE_W / strips) * i, 0, PAGE_W / strips + 0.6, bandH, h);
  }
  // Logo on a white chip (Super Admin can switch it off: Account Setup > Company Details).
  const showLogo = company.logoPlaces?.receipt !== false;
  const logoH = 34;
  const logoW = (LOGO_JPEG_W / LOGO_JPEG_H) * logoH;
  let titleY = 40;
  if (showLogo) {
    p.fillRound(MARGIN, 14, logoW + 16, logoH + 12, 8, "#ffffff");
    p.image(MARGIN + 8, 20, logoW, logoH);
    titleY = 76;
  }
  p.text(company.name || "Payment Receipt", MARGIN, titleY, { size: showLogo ? 14 : 19, bold: true, color: "#ffffff" });
  let hy = titleY + 15;
  if (company.website) {
    p.text(company.website, MARGIN, hy, { size: 9, color: "#dbe4ff" });
    hy += 13;
  }
  p.text("Payment Receipt", MARGIN, hy, { size: 9, color: "#dbe4ff" });

  const badgeText = paid ? statusLabel : String(statusLabel || "PENDING").toUpperCase();
  const badgeW = textWidth(badgeText, 9.5, true) + 34;
  const badgeX = PAGE_W - MARGIN - badgeW;
  p.fillRound(badgeX, 30, badgeW, 28, 14, paid ? "#16a34a" : "#d97706");
  p.strokeRound(badgeX, 30, badgeW, 28, 14, "#e5e7eb", 1.2);
  p.text(badgeText, badgeX + badgeW / 2, 48.3, { size: 9.5, bold: true, color: "#ffffff", align: "c" });

  // ---- meta strip ----
  let y = bandH + 30;
  const metas = [
    ["RECEIPT NO.", reference],
    ["CUSTOMER", tenantName],
    ["PAYMENT DATE", paymentDate],
    ["PAYMENT MODE", String(paymentMode || "").replace(/_/g, " ").toUpperCase()],
  ];
  const colW = contentW / 4;
  let metaLines = 1;
  const wrappedMeta = metas.map(([, v]) => {
    const ls = wrap(v || "-", 10.5, colW - 10, true);
    metaLines = Math.max(metaLines, ls.length);
    return ls;
  });
  metas.forEach(([label], i) => {
    const x = MARGIN + colW * i;
    p.text(label, x, y, { size: 7, color: "#64748b" });
    wrappedMeta[i].forEach((ln, j) => p.text(ln, x, y + 14 + j * 13, { size: 10.5, bold: true }));
  });
  y += 14 + metaLines * 13 + 14;

  // ---- detail cards ----
  const gap = 14;
  const cardW = (contentW - gap) / 2;
  const KEY_W = cardW * 0.4;
  const VAL_W = cardW - 24 - KEY_W;
  const rowsHeight = (rows) =>
    rows.reduce((h, [, v]) => h + Math.max(1, wrap(v, 9, VAL_W).length) * 11.5 + 3.5, 0);
  const drawCard = (x, top, h, title, rows) => {
    p.strokeRound(x, top, cardW, h, 7, "#e2e8f0", 0.9);
    p.text(title.toUpperCase(), x + 12, top + 20, { size: 7.5, bold: true, color: "#475569" });
    let ry = top + 38;
    rows.forEach(([k, v]) => {
      p.text(k, x + 12, ry, { size: 9, color: "#64748b" });
      const ls = wrap(v, 9, VAL_W);
      ls.forEach((ln, j) => p.text(ln, x + 12 + KEY_W, ry + j * 11.5, { size: 9 }));
      ry += ls.length * 11.5 + 3.5;
    });
  };
  const cardRow = (leftTitle, leftRows, rightTitle, rightRows) => {
    const h = 38 + Math.max(rowsHeight(leftRows), rowsHeight(rightRows)) + 4;
    drawCard(MARGIN, y, h, leftTitle, leftRows);
    drawCard(MARGIN + cardW + gap, y, h, rightTitle, rightRows);
    y += h + gap;
  };
  cardRow("Received by (service provider)", providerRows, "Customer details", customerRows);
  cardRow("License details", licenseRows, "Payment details", paymentRows);

  // ---- amount table ----
  const tableTop = y + 4;
  const rowH = 30;
  const cols = [
    { label: "DESCRIPTION", w: contentW * 0.36, align: "l" },
    { label: "USERS", w: contentW * 0.1, align: "r" },
    { label: "MONTHS", w: contentW * 0.12, align: "r" },
    { label: "RATE / USER / MONTH", w: contentW * 0.22, align: "r" },
    { label: "AMOUNT", w: contentW * 0.2, align: "r" },
  ];
  const hasCoupon = Boolean(couponCode);
  const nRows = hasCoupon ? 4 : 3;
  const totalTop = tableTop + rowH * (nRows - 1);
  p.strokeRound(MARGIN, tableTop, contentW, rowH * nRows, 7, "#e2e8f0", 0.9);
  p.fillRect(MARGIN + 1, tableTop + 1, contentW - 2, rowH - 1, "#f8fafc");
  p.fillRect(MARGIN + 1, totalTop, contentW - 2, rowH - 1.5, "#f0fdf4");
  for (let i = 1; i < nRows; i += 1) p.line(MARGIN, tableTop + rowH * i, MARGIN + contentW, "#e2e8f0");

  const cellX = (i, align) => {
    const start = MARGIN + cols.slice(0, i).reduce((a, c) => a + c.w, 0);
    return align === "r" ? start + cols[i].w - 12 : start + 12;
  };
  cols.forEach((c, i) =>
    p.text(c.label, cellX(i, c.align), tableTop + 19, { size: 7, bold: true, color: "#475569", align: c.align })
  );
  const vals = ["Telecalling CRM licence", String(users), String(months), rs(ratePerUser), rs(hasCoupon ? listPrice : total)];
  cols.forEach((c, i) =>
    p.text(vals[i], cellX(i, c.align), tableTop + rowH + 19, { size: 9.5, align: c.align })
  );
  if (hasCoupon) {
    const dy = tableTop + rowH * 2 + 19;
    const cLabel = `Coupon discount - ${couponCode}${couponLabel ? ` (${couponLabel})` : ""}${couponCapped ? " - max discount applied" : ""}`;
    p.text(cLabel, cellX(0, "l"), dy, { size: 9, color: "#166534" });
    p.text(`- ${rs(couponDiscount)}`, cellX(4, "r"), dy, { size: 9.5, color: "#166534", align: "r" });
  }
  p.text(paid ? "Total amount paid" : "Total amount", cellX(0, "l"), totalTop + 20, {
    size: 11,
    bold: true,
    color: "#166534",
  });
  p.text(
    "(non-GST receipt)",
    cellX(0, "l") + textWidth(paid ? "Total amount paid" : "Total amount", 11, true) + 6,
    totalTop + 20,
    { size: 8, color: "#166534" }
  );
  p.text(rs(total), cellX(4, "r"), totalTop + 20, { size: 12.5, bold: true, color: "#166534", align: "r" });

  y = tableTop + rowH * nRows + 20;
  wrap(totalWords, 10, contentW).forEach((ln, i) =>
    p.text(ln, MARGIN, y + i * 13, { size: 10, italic: true, color: "#475569" })
  );

  if (approvedBy) {
    const ay = y + wrap(totalWords, 10, contentW).length * 13 + 12;
    p.text("Approved by:", MARGIN, ay, { size: 10, color: "#64748b" });
    p.text(approvedBy, MARGIN + textWidth("Approved by: ", 10), ay, { size: 10.5, bold: true });
    y = ay;
  }

  // ---- footer ----
  const footTop = Math.max(y + 42, PAGE_H - 96);
  p.line(MARGIN, footTop, MARGIN + contentW, "#cbd5e1", 0.8, [3, 3]);
  p.text(
    "This is a computer-generated receipt and does not need a signature. Keep it for your records.",
    MARGIN,
    footTop + 18,
    { size: 8.5, color: "#64748b" }
  );

  // ---- assemble PDF ----
  const stream = p.ops.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(PAGE_W)} ${num(PAGE_H)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >>${showLogo ? " /XObject << /Im1 8 0 R >>" : ""} >> /Contents 7 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];

  // The PDF is built as an ASCII string, so the JPEG logo is written as hex (ASCIIHexDecode, then DCTDecode).
  if (showLogo) {
    const bin = atob(LOGO_JPEG_B64);
    let hexData = "";
    for (let i = 0; i < bin.length; i += 1) hexData += bin.charCodeAt(i).toString(16).padStart(2, "0");
    hexData += ">";
    objects.push(
      `<< /Type /XObject /Subtype /Image /Width ${LOGO_JPEG_W} /Height ${LOGO_JPEG_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${hexData.length} >>\nstream\n${hexData}\nendstream`
    );
  }

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

export function triggerPdfDownload(filename, pdfBytes) {
  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.toLowerCase().endsWith(".pdf") ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
