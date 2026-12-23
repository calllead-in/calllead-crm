import { safeMsg } from "@/lib/apiError";
import { NextResponse } from "next/server";
import { getServiceSupabase, getCallerProfile } from "@/lib/supabaseServer";
import { checkCoupon, couponLabel } from "@/lib/coupons";
import { computeLicenseQuote, PRICING_SLABS } from "@/lib/pricing";
import { getCompanyDetailsAsync } from "@/lib/companyDetails.server";
import { sendPaymentMail } from "@/lib/paymentMail.server";
import { approverFromProfile, cleanApproverDisplay, personName, roleLabel } from "@/lib/approverLabel";

export const dynamic = "force-dynamic";

const VIEW_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "admin",
  "billing",
  "billing_admin",
]);

const APPROVER_ROLES = new Set(["super_admin", "billing", "billing_admin"]);

const REQUEST_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "admin",
  "billing",
  "billing_admin",
]);

const KNOWN_TENANT_NAMES = {
  "1d6f9b9e-5a55-4352-a8c2-f5b51c74827e": "CallLead Technologies",
};

function normalizeRole(role) {
  return String(role || "").trim().toLowerCase();
}

function isGlobalStaffProfile(profile) {
  const role = normalizeRole(profile?.role);
  if (role === "super_admin") return true;
  if (role === "billing" || role === "billing_admin") return !profile?.tenant_id;
  return false;
}

function hasApprovePaymentsPermission(profile) {
  const role = normalizeRole(profile?.role);
  if (role === "super_admin") return true;
  const perms = profile?.permissions;
  if (perms && typeof perms === "object" && "approve_payments" in perms) {
    return Boolean(perms.approve_payments);
  }
  if (Array.isArray(profile?.capabilities) && profile.capabilities.length > 0) {
    return profile.capabilities.includes("approve_payments");
  }
  return APPROVER_ROLES.has(role);
}

function canApproveTransaction(profile) {
  const role = normalizeRole(profile?.role);
  return (
    APPROVER_ROLES.has(role) &&
    isGlobalStaffProfile(profile) &&
    hasApprovePaymentsPermission(profile)
  );
}

function isValidTenantProofPath(proofPath, tenantId) {
  const cleanedPath = String(proofPath || "").trim();
  const cleanedTenant = String(tenantId || "").trim();
  if (!cleanedPath || !cleanedTenant) return false;
  if (cleanedPath.includes("..") || cleanedPath.startsWith("/")) return false;
  return cleanedPath.startsWith(`${cleanedTenant}/`);
}

function generateTrackingId() {
  const year = new Date().getFullYear();
  const suffix = `${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  return `RCPT-${year}-${suffix}`;
}

function resolveTrackingId(tx) {
  return (
    tx?.metadata?.receipt_number ||
    tx?.metadata?.invoice_number ||
    tx?.gateway_order_id ||
    tx?.id ||
    ""
  );
}

function pickTenantNameFromRow(row) {
  if (!row || typeof row !== "object") return "";
  const candidate =
    row.tenant_name ||
    row.name ||
    row.company_name ||
    row.legal_name ||
    row.org_name ||
    row.title ||
    "";
  return String(candidate || "").trim();
}

function fallbackTenantName(tenantId, email) {
  const idStr = String(tenantId || "").trim().toLowerCase();
  if (idStr && KNOWN_TENANT_NAMES[idStr]) return KNOWN_TENANT_NAMES[idStr];
  const emailStr = String(email || "").trim().toLowerCase();
  if (emailStr.endsWith("@simple2call.com") || emailStr.endsWith("@calllead.in")) return "CallLead Technologies";
  return idStr ? `Tenant (${idStr.slice(0, 8)})` : "Unknown Tenant";
}

function formatApproverLabel(profile) {
  if (!profile) return "Approver";
  return approverFromProfile(profile) || "Staff";
}

function normalizePan(val) {
  const cleaned = String(val || "").trim().toUpperCase();
  return cleaned ? cleaned.slice(0, 15) : "";
}

function normalizeGstin(val) {
  const cleaned = String(val || "").trim().toUpperCase();
  return cleaned ? cleaned.slice(0, 20) : "";
}

export function calculateLicenseQuote(seatsCount, monthsCount) {
  const q = computeLicenseQuote(seatsCount, monthsCount);
  return {
    seats: q.users,
    months: q.months,
    duration_days: q.durationDays,
    slab_label: q.slabLabel,
    rate_per_user_per_month_rupees: q.ratePerMonth,
    per_user_total_rupees: q.perUserTotal,
    subtotal_rupees: q.totalAmount,
    subtotal_paise: Math.round(q.totalAmount * 100),
    gst_applicable: false,
    gst_rate_percent: 18,
    gst_amount_rupees: 0,
    total_payable_rupees: q.totalAmount,
    total_payable_paise: Math.round(q.totalAmount * 100),
  };
}

function resolveTenantId(profile, requestedTenantId) {
  if (isGlobalStaffProfile(profile)) return requestedTenantId || null;
  return profile.tenant_id || null;
}

async function resolveTenantName(supabase, tenantId, creatorId) {
  if (tenantId) {
    const { data: tRow } = await supabase
      .from("tenants")
      .select("*")
      .eq("id", tenantId)
      .maybeSingle();
    const picked = pickTenantNameFromRow(tRow);
    if (picked) return picked;
  }

  let creatorEmail = "";
  if (creatorId) {
    const { data: pRow } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", creatorId)
      .maybeSingle();
    creatorEmail = pRow?.email || "";
    if (pRow?.tenant_id) {
      const { data: tRow2 } = await supabase
        .from("tenants")
        .select("*")
        .eq("id", pRow.tenant_id)
        .maybeSingle();
      const picked2 = pickTenantNameFromRow(tRow2);
      if (picked2) return picked2;
    }
  }

  return fallbackTenantName(tenantId, creatorEmail);
}

// Renewal rule: if the tenant has a running license whose user count equals this payment's
// user count, the payment extends it (new period starts when the latest current period ends).
// Different user count = a separate new license (chosen start date).
async function findRenewalBase(supabase, tenantId, seatsAdded) {
  try {
    const nowMs = Date.now();
    const { data, error } = await supabase
      .from("license_periods")
      .select("seat_count, starts_at, ends_at")
      .eq("tenant_id", tenantId)
      .gt("ends_at", new Date(nowMs).toISOString());
    if (error || !data || data.length === 0) return null;
    let activeSeats = 0;
    let lastEnd = 0;
    for (const p of data) {
      const st = p.starts_at ? new Date(p.starts_at).getTime() : 0;
      const en = new Date(p.ends_at).getTime();
      if (st <= nowMs && en > nowMs) activeSeats += Math.max(0, Number(p.seat_count || 0));
      if (en > lastEnd) lastEnd = en;
    }
    if (activeSeats <= 0 || !lastEnd) return null;
    return {
      active_seats: activeSeats,
      ends_at: new Date(lastEnd).toISOString(),
      matches: activeSeats === Number(seatsAdded || 0),
    };
  } catch {
    return null;
  }
}

// Sent with each payment so receipts have the customer's details for every role.
const BILLING_KEYS = ["legal_name", "billing_contact_name", "billing_email", "billing_phone", "billing_address", "billing_city", "billing_state", "billing_pincode", "gstin", "pan_number"];

async function enrichTransactions(supabase, rows = []) {
  const tenantIds = [...new Set((rows || []).map((r) => r.tenant_id).filter(Boolean))];
  const profileIds = [
    ...new Set(
      (rows || [])
        .flatMap((r) => [r.created_by, r.metadata?.approved_by, r.metadata?.rejected_by])
        .filter(Boolean)
    ),
  ];

  const tenantMap = new Map();
  const billingMap = new Map();
  if (tenantIds.length > 0) {
    const { data: tRows } = await supabase.from("tenants").select("*").in("id", tenantIds);
    for (const t of tRows || []) {
      const picked = pickTenantNameFromRow(t);
      if (picked) tenantMap.set(String(t.id), picked);
      billingMap.set(String(t.id), Object.fromEntries(BILLING_KEYS.filter((k) => t[k]).map((k) => [k, t[k]])));
    }
  }

  const profileMap = new Map();
  if (profileIds.length > 0) {
    const { data: pRows } = await supabase.from("profiles").select("*").in("id", profileIds);
    for (const p of pRows || []) profileMap.set(String(p.id), p);
  }

  const enriched = [];
  for (const tx of rows || []) {
    const effectiveTenantId = tx.tenant_id || "";
    const rawProofPath = tx?.proof_path || tx?.metadata?.proof_path || "";
    const proofPath =
      rawProofPath && isValidTenantProofPath(rawProofPath, effectiveTenantId)
        ? rawProofPath
        : "";
    const proofName =
      tx?.proof_name ||
      tx?.metadata?.proof_name ||
      (proofPath ? proofPath.split("/").pop() : "");
    const proofType = tx?.proof_type || tx?.metadata?.proof_type || "";

    let proofUrl = "";
    if (proofPath) {
      const { data: signed } = await supabase.storage
        .from("payment-proofs")
        .createSignedUrl(proofPath, 60 * 60 * 6);
      if (signed?.signedUrl) proofUrl = signed.signedUrl;
    }

    const creator = tx.created_by ? profileMap.get(String(tx.created_by)) : null;
    const approver = tx.metadata?.approved_by
      ? profileMap.get(String(tx.metadata.approved_by))
      : null;
    const resolvedTenantId = effectiveTenantId || creator?.tenant_id || "";
    const tenantName =
      (resolvedTenantId && tenantMap.get(String(resolvedTenantId))) ||
      tx?.metadata?.tenant_name ||
      fallbackTenantName(resolvedTenantId, creator?.email);
    const trackingId = resolveTrackingId(tx);
    const rejecter = tx.metadata?.rejected_by ? profileMap.get(String(tx.metadata.rejected_by)) : null;
    // Prefer the live profile (so the NAME shows); fall back to stored text with any ID stripped.
    const approvedByDisplay =
      (approver ? formatApproverLabel(approver) : "") ||
      cleanApproverDisplay(tx?.metadata?.approved_by_display) ||
      tx?.metadata?.approved_by_name ||
      "";
    const rejectedByDisplay =
      (rejecter ? formatApproverLabel(rejecter) : "") ||
      cleanApproverDisplay(tx?.metadata?.rejected_by_display) ||
      "";
    const approvedByName = (approver ? personName(approver) : "") || tx?.metadata?.approved_by_name || "";
    const approvedByRole = (approver ? roleLabel(approver.role) : "") || roleLabel(tx?.metadata?.approved_by_role);

    const renewal = tx.status === "pending" ? await findRenewalBase(supabase, tx.tenant_id, tx.seats_added) : null;

    enriched.push({
      ...tx,
      renewal_active_seats: renewal ? renewal.active_seats : null,
      renewal_base_ends_at: renewal?.matches ? renewal.ends_at : null,
      tracking_id: trackingId,
      receipt_number: trackingId,
      tenant_name: tenantName,
      billing: billingMap.get(String(resolvedTenantId)) || {},
      approved_by_display: approvedByDisplay || null,
      approved_by_name: approvedByName || null,
      approved_by_role: approvedByRole || null,
      rejected_by_display: rejectedByDisplay || null,
      rejection_reason: tx?.metadata?.rejection_reason || null,
      rejected_at: tx?.metadata?.rejected_at || null,
      license_starts_at: tx?.metadata?.license_starts_at || null,
      proof_path: proofPath || null,
      proof_name: proofName || null,
      proof_type: proofType || null,
      proof_url: proofUrl || null,
      metadata: {
        ...(tx.metadata || {}),
        tracking_id: trackingId,
        receipt_number: trackingId,
        invoice_number: trackingId,
        tenant_name: tenantName,
        approved_by_display: approvedByDisplay || null,
        rejected_by_display: rejectedByDisplay || null,
        proof_path: proofPath || null,
        proof_name: proofName || null,
        proof_type: proofType || null,
        proof_url: proofUrl || null,
      },
    });
  }

  return enriched;
}

async function applySeatLicenseGrant(
  supabase,
  tenantId,
  seatsAdded,
  durationDays,
  reasonText,
  taxDetails = {},
  approverMeta = {},
  startsAt = null
) {
  const { data: tenant, error: tenantFetchErr } = await supabase
    .from("tenants")
    .select("*")
    .eq("id", tenantId)
    .single();

  if (tenantFetchErr || !tenant) {
    return { error: safeMsg(tenantFetchErr, "Tenant not found for seat allocation.") };
  }

  const currentMax = Number(tenant.max_licenses || 0);
  const nextMax = currentMax + Number(seatsAdded || 0);
  // Licence runs from the chosen activation date (default: now) for `durationDays`.
  const now = startsAt instanceof Date && !Number.isNaN(startsAt.getTime()) ? startsAt : new Date();
  const endsAt = new Date(now.getTime() + Number(durationDays || 30) * 24 * 60 * 60 * 1000);

  const periodInsert = {
    tenant_id: tenantId,
    seat_count: Number(seatsAdded || 0),
    starts_at: now.toISOString(),
    ends_at: endsAt.toISOString(),
    reason: reasonText,
  };

  // transaction_id links this licence period to the payment, so License History can show the payment date.
  const linkExtra = approverMeta.transaction_id ? { transaction_id: approverMeta.transaction_id } : {};
  let { error: periodErr } = await supabase.from("license_periods").insert({
    ...periodInsert,
    ...linkExtra,
    ...(approverMeta.approved_by_id ? { approved_by: approverMeta.approved_by_id } : {}),
    ...(approverMeta.approved_by_display
      ? { approved_by_display: approverMeta.approved_by_display }
      : {}),
  });

  if (periodErr && /column/i.test(periodErr.message || "")) {
    // older database without the optional columns: keep the payment link, drop the rest
    let fallbackRes = await supabase.from("license_periods").insert({ ...periodInsert, ...linkExtra });
    if (fallbackRes.error && /column/i.test(fallbackRes.error.message || "")) {
      fallbackRes = await supabase.from("license_periods").insert(periodInsert);
    }
    periodErr = fallbackRes.error;
  }
  if (periodErr) return { error: safeMsg(periodErr) };

  const tenantUpdatePayload = {
    max_licenses: nextMax,
    license_type: "paid",
    status: "active",
  };
  if (taxDetails.pan_number) tenantUpdatePayload.pan_number = taxDetails.pan_number;
  if (taxDetails.gstin) tenantUpdatePayload.gstin = taxDetails.gstin;

  const { data: updatedTenant, error: tenantUpdErr } = await supabase
    .from("tenants")
    .update(tenantUpdatePayload)
    .eq("id", tenantId)
    .select("*")
    .single();

  if (tenantUpdErr) return { error: safeMsg(tenantUpdErr) };

  return {
    tenant: updatedTenant,
    previous_max_licenses: currentMax,
    new_max_licenses: nextMax,
  };
}

export async function GET(req) {
  try {
    const supabase = getServiceSupabase();
    const caller = await getCallerProfile(req, supabase);
    if (caller.error) {
      return NextResponse.json({ error: caller.error }, { status: caller.status || 401 });
    }
    if (!VIEW_ROLES.has(normalizeRole(caller.profile.role))) {
      return NextResponse.json({ error: "Not authorized to view transactions." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const isGlobal = isGlobalStaffProfile(caller.profile);
    const tenantId = resolveTenantId(caller.profile, searchParams.get("tenant_id"));

    let query = supabase.from("transactions").select("*").order("created_at", { ascending: false });
    if (tenantId) {
      query = query.eq("tenant_id", tenantId);
    } else if (!isGlobal) {
      return NextResponse.json({ error: "No tenant assigned to user." }, { status: 400 });
    }

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: safeMsg(error) }, { status: 400 });

    const rowsEnriched = await enrichTransactions(supabase, data || []);
    const pendingCount = rowsEnriched.filter((t) => t.status === "pending").length;

    return NextResponse.json({
      ok: true,
      pricing_matrix: PRICING_SLABS,
      company: await getCompanyDetailsAsync(supabase),
      can_approve: canApproveTransaction(caller.profile),
      pending_count: pendingCount,
      transactions: rowsEnriched,
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeMsg(err, "Failed to load transactions.") },
      { status: 500 }
    );
  }
}

export async function POST(req) {
  try {
    const supabase = getServiceSupabase();
    const caller = await getCallerProfile(req, supabase);
    if (caller.error) {
      return NextResponse.json({ error: caller.error }, { status: caller.status || 401 });
    }
    if (!REQUEST_ROLES.has(normalizeRole(caller.profile.role))) {
      return NextResponse.json(
        { error: "Not authorized to submit license payment requests." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const isGlobal = isGlobalStaffProfile(caller.profile);
    const tenantId = isGlobal
      ? body.tenant_id || caller.profile.tenant_id || null
      : caller.profile.tenant_id || null;

    if (!tenantId) {
      return NextResponse.json({ error: "tenant_id is required." }, { status: 400 });
    }
    if (!isGlobal && body.tenant_id && String(body.tenant_id) !== String(tenantId)) {
      return NextResponse.json(
        { error: "Forbidden: cannot submit payment requests for another tenant." },
        { status: 403 }
      );
    }

    const { data: tenantRow } = await supabase
      .from("tenants")
      .select("*")
      .eq("id", tenantId)
      .maybeSingle();

    const tenantName = await resolveTenantName(supabase, tenantId, caller.profile.id);
    const seatsAdded = Number(body.seats_added ?? body.users_count ?? 0);
    const months = Number(body.months ?? 0);
    const durationDays =
      months > 0 ? Math.round(months * 30) : Number(body.duration_days || 30);
    const effectiveMonths =
      months > 0 ? months : Math.max(1, Math.round(durationDays / 30));

    if (!Number.isInteger(seatsAdded) || seatsAdded <= 0 || seatsAdded > 5000) {
      return NextResponse.json(
        { error: "Users/seats count must be a whole number between 1 and 5000." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(durationDays) || durationDays <= 0 || durationDays > 3650) {
      return NextResponse.json(
        { error: "Duration must be a valid positive period." },
        { status: 400 }
      );
    }

    const quote = calculateLicenseQuote(seatsAdded, effectiveMonths);

    // Optional coupon: the server decides the real price, whatever the form showed.
    let coupon = null;
    let couponEffect = null;
    const couponCode = String(body.coupon_code || "").trim();
    if (couponCode) {
      const cc = await checkCoupon(supabase, {
        code: couponCode,
        tenantId,
        quote: { seats: seatsAdded, duration_days: durationDays, subtotal_paise: quote.subtotal_paise },
      });
      if (cc.error) return NextResponse.json({ error: cc.error }, { status: 400 });
      coupon = cc.coupon;
      couponEffect = cc.effect;
    }
    const finalSeats = couponEffect ? couponEffect.seats_total : seatsAdded;
    const finalDays = couponEffect ? couponEffect.duration_days_total : durationDays;
    const finalAmountPaise = couponEffect ? couponEffect.total_payable_paise : quote.total_payable_paise;
    // Start date the customer wants (renewal: the day after the running license ends). Never in the past.
    const todayIst = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
    let requestedStartDate = String(body.start_date || "").trim();
    if (requestedStartDate && !/^\d{4}-\d{2}-\d{2}$/.test(requestedStartDate)) {
      return NextResponse.json({ error: "License start date must be a valid date." }, { status: 400 });
    }
    if (requestedStartDate && requestedStartDate < todayIst) requestedStartDate = todayIst;
    const paymentMethod = String(body.payment_method || body.gateway || "bank_transfer")
      .trim()
      .toLowerCase();
    const referenceNote = String(body.reference_note || body.utr || "").trim();
    const rawProofPath = String(body.proof_path || "").trim();
    const proofName = String(body.proof_name || "").trim();
    const proofType = String(body.proof_type || "").trim();
    const panNumber = normalizePan(body.pan_number) || normalizePan(tenantRow?.pan_number);
    const gstin = normalizeGstin(body.gstin) || normalizeGstin(tenantRow?.gstin);

    if (!referenceNote) {
      return NextResponse.json(
        { error: "Please enter a UTR / NEFT / UPI reference number." },
        { status: 400 }
      );
    }
    if (rawProofPath && !isValidTenantProofPath(rawProofPath, tenantId)) {
      return NextResponse.json(
        { error: "Invalid payment proof path for this tenant." },
        { status: 400 }
      );
    }

    const { data: existingUtrTx } = await supabase
      .from("transactions")
      .select("id, status")
      .ilike("gateway_payment_id", referenceNote)
      .in("status", ["pending", "processing", "paid"])
      .limit(1)
      .maybeSingle();

    if (existingUtrTx) {
      return NextResponse.json(
        { error: "This UTR / payment reference number has already been submitted or processed." },
        { status: 409 }
      );
    }

    const status = "pending";
    const planCode = `${seatsAdded}u_${effectiveMonths}m_${quote.rate_per_user_per_month_rupees}inr`;
    const trackingId = generateTrackingId();

    const metaPayload = {
      mode: "approval_required",
      tracking_id: trackingId,
      tenant_name: tenantName,
      pan_number: panNumber || null,
      gstin: gstin || null,
      payment_method: paymentMethod,
      reference_note: referenceNote,
      proof_path: rawProofPath || null,
      proof_name: proofName || null,
      proof_type: proofType || null,
      months: effectiveMonths,
      requested_start_date: requestedStartDate || null,
      ...(coupon
        ? {
            coupon: {
              id: coupon.id,
              code: coupon.code,
              label: couponLabel(coupon),
              percent: Number(coupon.value),
              max_discount_rupees: coupon.max_discount_rupees ?? null,
              discount_paise: couponEffect.discount_paise,
              capped: couponEffect.capped,
              list_price_paise: quote.subtotal_paise,
              paid_users: seatsAdded,
              paid_days: durationDays,
            },
          }
        : {}),
      rate_per_user_per_month_rupees: quote.rate_per_user_per_month_rupees,
      slab_label: quote.slab_label,
      gst_applicable: false,
      gst_rate_percent: 18,
      gst_note:
        "GST is additional; currently GST is not collected so no GST invoice is issued. Standard receipt/invoice only; once GST starts, 18% GST will apply with a GST invoice.",
      invoice_number: trackingId,
      receipt_number: trackingId,
      requested_by_id: caller.profile.id || null,
      requested_by_email: caller.profile.email || null,
      requested_by_role: caller.profile.role || null,
    };

    const insertRow = {
        tenant_id: tenantId,
        created_by: caller.profile.id,
        gateway: paymentMethod,
        gateway_order_id: trackingId,
        gateway_payment_id: referenceNote,
        plan_code: planCode,
        seats_added: finalSeats,
        duration_days: finalDays,
        amount: finalAmountPaise,
        currency: "INR",
        status,
        paid_at: null,
        transaction_date: new Date().toISOString(),
        proof_path: rawProofPath || null,
        proof_name: proofName || null,
        proof_type: proofType || null,
        pan_number: panNumber || null,
        gstin: gstin || null,
        metadata: metaPayload,
    };
    let { data: createdTx, error: insErr } = await supabase.from("transactions").insert(insertRow).select("*").single();
    if (insErr && /transaction_date/i.test(insErr.message || "")) {
      // Column not migrated yet: still save the request.
      const { transaction_date: _skip, ...withoutDate } = insertRow;
      ({ data: createdTx, error: insErr } = await supabase.from("transactions").insert(withoutDate).select("*").single());
    }

    if (insErr) return NextResponse.json({ error: safeMsg(insErr) }, { status: 400 });

    if (coupon && createdTx) {
      const undo = async (msg) => {
        await supabase.from("coupon_redemptions").delete().eq("transaction_id", createdTx.id);
        await supabase.from("transactions").delete().eq("id", createdTx.id);
        return NextResponse.json({ error: msg }, { status: 400 });
      };
      const { data: red, error: redErr } = await supabase
        .from("coupon_redemptions")
        .insert({
          coupon_id: coupon.id,
          tenant_id: tenantId,
          transaction_id: createdTx.id,
          code: coupon.code,
          discount_paise: couponEffect.discount_paise,
          extra_days: couponEffect.extra_days,
          extra_users: couponEffect.extra_users,
          status: "applied",
        })
        .select("id")
        .single();
      if (redErr || !red) return await undo(redErr?.message || "Could not apply the coupon. Please try again.");
      // Two people using the last slot at the same moment: the later one is turned back.
      const { count: usedNow } = await supabase
        .from("coupon_redemptions")
        .select("id", { count: "exact", head: true })
        .eq("coupon_id", coupon.id)
        .eq("status", "applied");
      if (coupon.max_uses != null && (usedNow || 0) > Number(coupon.max_uses)) {
        return await undo("This coupon has reached its usage limit.");
      }
    }

    const [enrichedTx] = await enrichTransactions(supabase, [createdTx]);
    await sendPaymentMail(supabase, enrichedTx, false);
    return NextResponse.json({ ok: true, transaction: enrichedTx, quote }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeMsg(err, "Failed to submit payment request.") },
      { status: 500 }
    );
  }
}

export async function PATCH(req) {
  let claimedTxId = null; // set while an approval is in progress, so a crash can put it back to pending
  const supabaseForRevert = getServiceSupabase();
  try {
    const supabase = getServiceSupabase();
    const caller = await getCallerProfile(req, supabase);
    if (caller.error) {
      return NextResponse.json({ error: caller.error }, { status: caller.status || 401 });
    }
    if (!canApproveTransaction(caller.profile)) {
      return NextResponse.json(
        { error: "Only authorized global billing staff or Super Admin can approve or reject payments." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const transactionId = body.transaction_id || body.id;
    const action = String(body.action || "").toLowerCase();

    if (!transactionId || !["approve", "reject"].includes(action)) {
      return NextResponse.json(
        { error: "transaction_id and valid action ('approve' or 'reject') are required." },
        { status: 400 }
      );
    }

    const { data: tx, error: txErr } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", transactionId)
      .single();

    if (txErr || !tx) {
      return NextResponse.json({ error: safeMsg(txErr, "Transaction not found.") }, { status: 404 });
    }
    if (tx.status === "paid") {
      return NextResponse.json({ error: "Payment is already approved." }, { status: 409 });
    }
    if (tx.status === "processing") {
      return NextResponse.json({ error: "Payment approval is already in progress." }, { status: 409 });
    }

    const tenantName = await resolveTenantName(supabase, tx.tenant_id, tx.created_by);
    const trackingId = resolveTrackingId(tx) || generateTrackingId();
    const approverDisplay = formatApproverLabel(caller.profile);

    if (action === "reject" && String(body.reason || "").trim().length < 3) {
      return NextResponse.json(
        { error: "Please enter the reason for declining this payment." },
        { status: 400 }
      );
    }

    // Start of the new license: the approver's chosen date (default today), or - for a renewal with
    // the same user count - the moment the running license ends.
    let licenseStart = null;
    let isRenewal = false;
    if (action === "approve" && String(body.start_mode || "") === "renewal") {
      const base = await findRenewalBase(supabase, tx.tenant_id, tx.seats_added);
      if (!base || !base.matches) {
        return NextResponse.json(
          { error: "This payment no longer matches a running license (user count differs). Choose a start date instead." },
          { status: 400 }
        );
      }
      licenseStart = new Date(base.ends_at);
      isRenewal = true;
    } else if (action === "approve" && body.start_date) {
      const raw = String(body.start_date).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return NextResponse.json({ error: "Activation date must be a valid date." }, { status: 400 });
      }
      const picked = new Date(`${raw}T00:00:00+05:30`);
      if (Number.isNaN(picked.getTime())) {
        return NextResponse.json({ error: "Activation date must be a valid date." }, { status: 400 });
      }
      const todayIst = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
      licenseStart = raw === todayIst ? new Date() : picked;
      // If the running license ends within 24h before the chosen date, start exactly when it ends (no gap).
      try {
        const { data: runs } = await supabase
          .from("license_periods").select("ends_at").eq("tenant_id", tx.tenant_id).gt("ends_at", new Date().toISOString());
        const lastEnd = Math.max(0, ...(runs || []).map((r) => new Date(r.ends_at).getTime() || 0));
        if (lastEnd && licenseStart.getTime() > lastEnd && licenseStart.getTime() - lastEnd < 24 * 3600000) {
          licenseStart = new Date(lastEnd);
        }
      } catch {
        // keep the chosen date
      }
    }

    if (action === "reject") {
      const { data: rejectedTx, error: rejErr } = await supabase
        .from("transactions")
        .update({
          gateway_order_id: trackingId,
          status: "rejected",
          metadata: {
            ...(tx.metadata || {}),
            tracking_id: trackingId,
            receipt_number: trackingId,
            invoice_number: trackingId,
            tenant_name: tenantName,
            rejected_by: caller.profile.id,
            rejected_by_name: caller.profile.full_name || null,
            rejected_by_email: caller.profile.email || null,
            rejected_by_role: caller.profile.role || null,
            rejected_by_display: approverDisplay,
            rejected_at: new Date().toISOString(),
            rejection_reason: String(body.reason || "").trim().slice(0, 500),
          },
        })
        .eq("id", tx.id)
        .eq("status", "pending")
        .select("*")
        .maybeSingle();

      if (rejErr) return NextResponse.json({ error: safeMsg(rejErr) }, { status: 400 });
      if (!rejectedTx) {
        return NextResponse.json({ error: "Transaction is no longer pending." }, { status: 409 });
      }

      try {
        await supabase.rpc("release_coupon", { p_transaction_id: tx.id });
      } catch {
        // coupons not set up yet: nothing to release
      }

      const [enrichedRejected] = await enrichTransactions(supabase, [rejectedTx]);
      return NextResponse.json({ ok: true, transaction: enrichedRejected });
    }

    const { data: claimedTx, error: claimErr } = await supabase
      .from("transactions")
      .update({ status: "processing", gateway_order_id: trackingId })
      .eq("id", tx.id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();

    if (claimErr) return NextResponse.json({ error: safeMsg(claimErr) }, { status: 400 });
    if (claimedTx) claimedTxId = claimedTx.id;
    if (!claimedTx) {
      return NextResponse.json(
        { error: "Payment is already being processed or has already been handled." },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const seatsAdded = Number(claimedTx.seats_added || 0);
    const durationDays = Number(claimedTx.duration_days || 30);
    const panNumber = normalizePan(claimedTx.pan_number || claimedTx.metadata?.pan_number);
    const gstin = normalizeGstin(claimedTx.gstin || claimedTx.metadata?.gstin);
    const reasonText = `Approved by ${approverDisplay} (${tenantName}) +${seatsAdded} seats, ${durationDays}d${isRenewal ? " (renewal)" : ""} · Receipt: ${trackingId}${licenseStart ? ` · Starts ${licenseStart.toISOString().slice(0, 10)}` : ""}`;

    const grant = await applySeatLicenseGrant(
      supabase,
      claimedTx.tenant_id,
      seatsAdded,
      durationDays,
      reasonText,
      { pan_number: panNumber, gstin },
      { approved_by_id: caller.profile.id, approved_by_display: approverDisplay, transaction_id: claimedTx.id },
      licenseStart
    );

    if (grant.error) {
      await supabase
        .from("transactions")
        .update({ status: "pending" })
        .eq("id", claimedTx.id)
        .eq("status", "processing");
      return NextResponse.json(
        { error: `Seat grant failed, transaction reverted to pending: ${grant.error}` },
        { status: 400 }
      );
    }

    const approveRow = {
        status: "paid",
        paid_at: nowIso,
        transaction_date: nowIso,
        pan_number: panNumber || null,
        gstin: gstin || null,
        metadata: {
          ...(claimedTx.metadata || {}),
          tracking_id: trackingId,
          tenant_name: tenantName,
          invoice_number: trackingId,
          receipt_number: trackingId,
          pan_number: panNumber || null,
          gstin: gstin || null,
          approved_by: caller.profile.id,
          approved_by_name: caller.profile.full_name || null,
          approved_by_user_id: caller.profile.user_id || null,
          approved_by_email: caller.profile.email || null,
          approved_by_role: caller.profile.role || null,
          approved_by_display: approverDisplay,
          approved_at: nowIso,
          license_renewal: isRenewal,
          license_starts_at: (licenseStart || new Date(nowIso)).toISOString(),
          gst_applicable: false,
          gst_rate_percent: 18,
        },
      };
    const runApprove = (row) =>
      supabase
        .from("transactions")
        .update(row)
        .eq("id", claimedTx.id)
        .eq("status", "processing")
        .select("*")
        .single();
    let { data: approvedTx, error: appErr } = await runApprove(approveRow);
    if (appErr && /transaction_date/i.test(appErr.message || "")) {
      // Column not migrated yet: still approve.
      const { transaction_date: _skip, ...withoutDate } = approveRow;
      ({ data: approvedTx, error: appErr } = await runApprove(withoutDate));
    }

    if (appErr) return NextResponse.json({ error: safeMsg(appErr) }, { status: 400 });

    claimedTxId = null;
    const [enrichedApproved] = await enrichTransactions(supabase, [approvedTx]);
    await sendPaymentMail(supabase, enrichedApproved, true);
    return NextResponse.json({ ok: true, transaction: enrichedApproved, license_update: grant });
  } catch (err) {
    if (claimedTxId) {
      try {
        await supabaseForRevert.from("transactions").update({ status: "pending" }).eq("id", claimedTxId).eq("status", "processing");
      } catch {
        // nothing more we can do here
      }
    }
    return NextResponse.json(
      { error: safeMsg(err, "Failed to update transaction status.") },
      { status: 500 }
    );
  }
}
