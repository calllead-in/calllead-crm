// SERVER ONLY. Where customers pay. Imported by app/api/billing/pay-info, never by browser code, so these
// details are not shipped to every visitor's browser. Set the env vars in Vercel (Project > Settings > Environment
// Variables) and the values below are no longer used. Remove the fallback values once the env vars are set.
const env = (k, d = "") => String(process.env[k] ?? d).trim();

export function getPaymentDestinations() {
  return {
    neft: {
      accountName: env("PAY_NEFT_ACCOUNT_NAME", "Mr. Sachin Subhash Waghmare"),
      accountNumber: env("PAY_NEFT_ACCOUNT_NUMBER", "10060571752"),
      ifsc: env("PAY_NEFT_IFSC", "IDFB0040112"),
      swift: env("PAY_NEFT_SWIFT", "IDFBINBBMUM"),
      bankName: env("PAY_NEFT_BANK_NAME", "IDFC FIRST"),
      branch: env("PAY_NEFT_BRANCH", "Thane Branch"),
    },
    upi: {
      payeeName: env("PAY_UPI_PAYEE_NAME", "Mr. Sachin Subhash Waghmare"),
      upiId: env("PAY_UPI_ID", "mesachin38-1@oksbi"),
      upiNumber: env("PAY_UPI_NUMBER", "+91 8452066097"),
    },
    // Optional: a Razorpay / Cashfree / bank payment-link page. Shown as a "Pay online" button when set.
    paymentLink: env("PAY_PAYMENT_LINK_URL"),
  };
}

// upi://pay link; opens any UPI app on a phone and is what the QR code encodes.
export function buildUpiLink({ upiId, payeeName, amount, note }) {
  const p = new URLSearchParams();
  p.set("pa", upiId);
  p.set("pn", payeeName);
  if (amount) p.set("am", String(Math.round(Number(amount))));
  p.set("cu", "INR");
  if (note) p.set("tn", String(note).slice(0, 60));
  return `upi://pay?${p.toString().replace(/\+/g, "%20")}`;
}
