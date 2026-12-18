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
    `Receipt No:       ${receiptNumber || "-"}`,
    `Status:           ${String(status || "PAID").toUpperCase()}`,
    `Tenant Name:      ${tenantName || "-"}`,
    `Transaction Date: ${transactionDate || "-"}`,
    `Payment Method:   ${paymentMethod || "-"}`,
    `Reference / UTR:  ${reference || "-"}`,
    `Seats / Months:   ${seats || 0} users / ${months || 0} month(s)`,
    couponCode
      ? `Coupon Applied:   ${couponCode} (${discountPercent || 0}% off)`
      : "Coupon Applied:   None",
    `Amount Paid:      INR ${Number(amountRupees || 0).toFixed(2)}`,
    `Approved By:      ${approvedBy || "-"}`,
    "------------------------------------------------------------",
    company.address ? `Address: ${company.address}` : "",
    company.gstin ? `GSTIN:   ${company.gstin}` : "",
    company.pan ? `PAN:     ${company.pan}` : "",
    company.email || company.phone
      ? `Contact: ${[company.email, company.phone].filter(Boolean).join(" | ")}`
      : "",
  ].filter(Boolean);

  const contentOps = ["BT", "/F1 11 Tf", "50 760 Td", "16 TL"];
  lines.forEach((line, idx) => {
    if (idx === 0) {
      contentOps.push("/F2 14 Tf", `(${pdfEscape(line)}) Tj`, "/F1 11 Tf");
    } else {
      contentOps.push("T*", `(${pdfEscape(line)}) Tj`);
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
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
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
