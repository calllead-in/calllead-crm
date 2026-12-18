"use client";

import { useEffect, useMemo, useState } from "react";
import { resolveTenantNameFromRecord } from "@/app/components/account-setup/LicenseHistoryTab";
import RecordsToolbar from "@/app/components/billing/RecordsToolbar";
import { DEFAULT_DATE_FILTER, matchesDateFilter, dateFilterLabel, downloadRecords } from "@/lib/billingRecords";

function formatKycApproverCell(item, viewerIsPrivileged) {
  const statusVal = String(item?.status || "").toLowerCase();
  if (!["approved", "verified"].includes(statusVal)) {
    return statusVal === "rejected" ? "Rejected" : "Pending approval";
  }

  const roleRaw = String(item?.approved_by_role || "").toLowerCase();
  const deptLabel =
    item?.approved_by_department ||
    (roleRaw === "super_admin"
      ? "Super Admin"
      : roleRaw === "billing" || roleRaw === "billing_admin"
      ? "Billing"
      : item?.approved_by_role || "Billing");

  if (!viewerIsPrivileged) {
    return deptLabel;
  }

  const name = item?.approved_by_name || "Approved";
  const userId = item?.approved_by_user_id || item?.approved_by || "—";
  return `${name} · ID: ${userId} · ${deptLabel}`;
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
  const [kycTenantId, setKycTenantId] = useState(
    selectedTenantScope || profile?.tenant_id || ""
  );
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
    if (statusFilterProp) {
      setKycStatusFilter(statusFilterProp);
    }
  }, [statusFilterProp]);

  useEffect(() => {
    if (!isGlobalStaff && selectedTenantScope) {
      setKycTenantId(selectedTenantScope);
    } else if (!isGlobalStaff && profile?.tenant_id && !kycTenantId) {
      setKycTenantId(profile.tenant_id);
    }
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
    return list.filter((t) => {
      const name = String(t.name || "").toLowerCase();
      const id = String(t.id || "").toLowerCase();
      const pan = String(t.pan_number || "").toLowerCase();
      return name.includes(q) || id.includes(q) || pan.includes(q);
    });
  }, [tenants, kycTenantSearch]);

  const filteredKycSubmissions = useMemo(() => {
    const q = kycSearchQuery.trim().toLowerCase();
    return (kycSubmissions || []).filter((item) => {
      const st = String(item?.status || "pending").toLowerCase();
      if (
        kycStatusFilter === "pending" &&
        !["pending", "submitted"].includes(st)
      ) {
        return false;
      }
      if (
        kycStatusFilter === "approved" &&
        !["approved", "verified"].includes(st)
      ) {
        return false;
      }
      if (kycStatusFilter === "rejected" && st !== "rejected") {
        return false;
      }
      if (!matchesDateFilter(item?.updated_at || item?.created_at, kycDateFilter)) {
        return false;
      }
      if (!q) return true;
      const tenantName = resolveTenantNameFromRecord(item, tenants);
      return [
        tenantName,
        item?.legal_name,
        item?.pan_number,
        item?.gstin,
        item?.approved_by_name,
        item?.approved_by_user_id,
        item?.approved_by_department,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [kycSubmissions, kycStatusFilter, kycSearchQuery, kycDateFilter, tenants]);

  const canDownloadKyc =
    isSuperAdmin || ["billing", "billing_admin"].includes(String(profile?.role || ""));
  const kycRowKey = (item) => String(item.id || item.tenant_id);

  async function runKycDownload(list, label = "") {
    setKycDlBusy(true);
    setKycDlProgress("Preparing…");
    try {
      const r = await downloadRecords({
        kind: "kyc",
        items: list,
        tenants,
        filterLabel: label,
        onProgress: (d, n) => setKycDlProgress(`Preparing ${d} / ${n}…`),
      });
      onNotify?.(
        r.ok
          ? `Downloaded ${r.count} KYC record(s)${r.failed ? ` (${r.failed} document(s) could not be fetched, see notes.txt)` : ""}.`
          : r.error
      );
    } catch (e) {
      onNotify?.(`Download failed: ${e?.message || "error"}`);
    } finally {
      setKycDlBusy(false);
      setKycDlProgress("");
    }
  }

  async function handleKycDecision(kycItem, decision) {
    if (!session?.access_token || !kycItem) return;
    const targetId = kycItem.id || kycItem.tenant_id;
    setKycActionId(targetId);
    setKycError("");
    try {
      const res = await fetch("/api/kyc", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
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
        const msg = data?.error || `Failed to ${decision} KYC.`;
        setKycError(msg);
        onNotify?.(msg);
        return;
      }
      const tenantLabel = resolveTenantNameFromRecord(kycItem, tenants);
      onNotify?.(
        `KYC ${
          decision === "approve" ? "approved" : "rejected"
        } for ${tenantLabel}. Tenant user will be notified.`
      );
      await onLoadKyc?.();
      await onReloadWorkspace?.();
    } finally {
      setKycActionId("");
    }
  }

  async function handleSaveKyc(e) {
    e.preventDefault();
    if (!session?.access_token) return;
    const effectiveTenantId = isGlobalStaff
      ? kycTenantId
      : kycTenantId || profile?.tenant_id || "";
    if (!effectiveTenantId) {
      setKycError("Please select or search a tenant before saving KYC details.");
      return;
    }

    setKycSaving(true);
    setKycError("");
    try {
      const fd = new FormData();
      fd.append("tenant_id", effectiveTenantId);
      fd.append("legal_name", legalName.trim());
      fd.append("pan_number", panNumber.trim().toUpperCase());
      fd.append("gstin", gstin.trim().toUpperCase());
      if (isGlobalStaff) {
        fd.append("entry_mode", "manual_reference_by_billing");
      }
      if (kycFile) {
        fd.append("file", kycFile);
      }

      const res = await fetch("/api/kyc", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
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
      onNotify?.(
        isGlobalStaff
          ? "Manual reference KYC saved for the selected tenant."
          : "KYC details and PAN document saved."
      );
      await onLoadKyc?.();
      await onReloadWorkspace?.();
    } catch (err) {
      const msg = err?.message || "Failed to save KYC details.";
      setKycError(msg);
      onNotify?.(msg);
    } finally {
      setKycSaving(false);
    }
  }

  return (
    <div
      className="s8-card-33"
    >
      <div
        className="s8-bar-4"
      >
        <div>
          <h3 className="s8-heading-8">KYC &amp; PAN Verification</h3>
          <p className="s8-text">
            {isAuditViewer
              ? "Review all-tenant KYC submissions, inspect uploaded PAN/documents, and approve or reject to notify the tenant user."
              : "Upload PAN card and billing KYC details for account compliance and receipts."}
          </p>
        </div>

        {!isAuditViewer && kycRecord?.status && (
          <div className="s8-row-15">
            <span
              className="s8-text-40" style={{ "--s8-background": kycRecord.status === "verified" || kycRecord.status === "approved" ? "#dcfce7" : kycRecord.status === "rejected" ? "#fee2e2" : "#eff6ff", "--s8-color": kycRecord.status === "verified" || kycRecord.status === "approved" ? "#166534" : kycRecord.status === "rejected" ? "#991b1b" : "#1d4ed8" }}
            >
              KYC Status: {kycRecord.status}
            </span>
            {["approved", "verified"].includes(
              String(kycRecord.status || "").toLowerCase()
            ) && (
              <span className="s8-text-41">
                ({formatKycApproverCell(kycRecord, false)})
              </span>
            )}
          </div>
        )}
      </div>

      {isAuditViewer && (
        <div className="s8-div-8">
          <div
            className="s8-bar-3"
          >
            <strong className="s8-text-20">
              Tenant KYC Requests ({filteredKycSubmissions.length} of{" "}
              {kycSubmissions.length})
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
              <select
                value={kycStatusFilter}
                onChange={(e) => setKycStatusFilter(e.target.value)}
                className="s8-control-21"
              >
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
            <table
              className="s8-table-2"
            >
              <thead>
                <tr
                  className="s8-thead-2"
                >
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
                  <th className="s8-cell-7">Legal Name</th>
                  <th className="s8-cell-7">PAN / GSTIN</th>
                  <th className="s8-cell-7">Document</th>
                  <th className="s8-cell-7">Status</th>
                  <th className="s8-cell-7">
                    Approved By (Name, User ID &amp; Role)
                  </th>
                  <th className="s8-cell-7">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredKycSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="s8-cell-14">
                      No matching tenant KYC submissions found.
                    </td>
                  </tr>
                ) : (
                  filteredKycSubmissions.map((item, i) => {
                    const statusVal = String(
                      item.status || "pending"
                    ).toLowerCase();
                    const isApproved =
                      statusVal === "approved" || statusVal === "verified";
                    const isRejected = statusVal === "rejected";
                    const rowKey = item.id || item.tenant_id || i;
                    const isBusy =
                      kycActionId === (item.id || item.tenant_id);
                    return (
                      <tr
                        key={rowKey}
                        className="s8-thead-5"
                      >
                        {canDownloadKyc && (
                          <td className="s8-cell-7">
                            <input
                              type="checkbox"
                              aria-label="Select row"
                              checked={kycPicked.includes(kycRowKey(item))}
                              onChange={(e) =>
                                setKycPicked((p) =>
                                  e.target.checked ? [...p, kycRowKey(item)] : p.filter((x) => x !== kycRowKey(item))
                                )
                              }
                            />
                          </td>
                        )}
                        <td className="s8-cell-15">
                          {resolveTenantNameFromRecord(item, tenants)}
                        </td>
                        <td className="s8-cell-7">
                          {item.legal_name || "—"}
                        </td>
                        <td className="s8-cell-11">
                          <div>PAN: {item.pan_number || "—"}</div>
                          {item.gstin && <div>GSTIN: {item.gstin}</div>}
                        </td>
                        <td className="s8-cell-11">
                          {item.document_url ? (
                            <a
                              href={item.document_url}
                              target="_blank"
                              rel="noreferrer"
                              className="s8-text-42"
                            >
                              {item.document_name || "View Document"}
                            </a>
                          ) : (
                            item.document_name || "No document"
                          )}
                        </td>
                        <td className="s8-cell-7">
                          <span
                            className="s8-text-13" style={{ "--s8-background": isApproved ? "#dcfce7" : isRejected ? "#fee2e2" : "#fef9c3", "--s8-color": isApproved ? "#166534" : isRejected ? "#991b1b" : "#854d0e" }}
                          >
                            {statusVal}
                          </span>
                        </td>
                        <td
                          className="s8-cell-17"
                        >
                          {formatKycApproverCell(item, true)}
                        </td>
                        <td className="s8-cell-7">
                          <div className="s8-row-16">
                            <button
                              type="button"
                              disabled={isBusy || isApproved}
                              onClick={() =>
                                handleKycDecision(item, "approve")
                              }
                              className={`s8-btn-40${isApproved ? " s8-btn-40-on" : ""}`}
                            >
                              {isApproved ? "Approved" : "Approve"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || isRejected}
                              onClick={() =>
                                handleKycDecision(item, "reject")
                              }
                              className={`s8-btn-41${isRejected ? " s8-btn-41-on" : ""}`}
                            >
                              Reject
                            </button>
                            {canDownloadKyc && (
                              <button
                                type="button"
                                disabled={kycDlBusy}
                                onClick={() => runKycDownload([item])}
                                className="s8-btn-40"
                                title="ZIP: the customer's KYC file + CSV with all details"
                              >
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
        <form
          onSubmit={handleSaveKyc}
          className="s8-form-3" style={{ ...(isGlobalStaff
              ? {
                  paddingTop: 14,
                  borderTop: "1px solid #e2e8f0",
                }
              : {}) }}
        >
          {isGlobalStaff && (
            <div>
              <strong className="s8-text-20">
                Manual KYC Reference Entry (Customer-Provided Details)
              </strong>
              <p className="s8-text-2">
                Search and pick a specific tenant only when adding customer-shared KYC details for reference.
              </p>
            </div>
          )}

          <div
            className="s8-grid-9"
          >
            {isGlobalStaff && (
              <>
                <label
                  className="s8-label-3"
                >
                  Search Tenant
                  <input
                    type="text"
                    name="kyc_tenant_search"
                    autoComplete="off"
                    placeholder="Search tenant name or ID..."
                    value={kycTenantSearch}
                    onChange={(e) => setKycTenantSearch(e.target.value)}
                    className="s8-control-25"
                  />
                </label>

                <label
                  className="s8-label-3"
                >
                  Select Tenant *
                  <select
                    value={kycTenantId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setKycTenantId(nextId);
                      const foundTenant = (tenants || []).find(
                        (t) => String(t.id) === String(nextId)
                      );
                      if (foundTenant?.name && !legalName) {
                        setLegalName(foundTenant.name);
                      }
                    }}
                    required
                    className="s8-control-26"
                  >
                    <option value="">
                      {matchingTenantsForKyc.length > 0
                        ? "Select matching tenant"
                        : "No matching tenant"}
                    </option>
                    {matchingTenantsForKyc.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name || t.id}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            <label
              className="s8-label-3"
            >
              Account / Legal Name
              <input
                type="text"
                placeholder="Enter legal or business name"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                className="s8-control-19"
              />
            </label>

            <label
              className="s8-label-3"
            >
              PAN Card Number *
              <input
                type="text"
                placeholder="e.g. ABCDE1234F"
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                required
                className="s8-control-19"
              />
            </label>

            <label
              className="s8-label-3"
            >
              GSTIN (Optional)
              <input
                type="text"
                placeholder="e.g. 27ABCDE1234F1Z5"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                className="s8-control-19"
              />
            </label>

            <label
              className="s8-label-3"
            >
              PAN Card / KYC Document (Image or PDF)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setKycFile(e.target.files?.[0] || null)}
                className="s8-control-20"
              />
            </label>
          </div>

          <div className="s8-row-17">
            <button
              type="submit"
              disabled={kycSaving || kycLoading}
              className="s8-btn-28"
            >
              {kycSaving
                ? "Saving KYC..."
                : isGlobalStaff
                ? "Add Reference KYC"
                : "Save KYC Details"}
            </button>

            {!isGlobalStaff && kycRecord?.document_url && (
              <a
                href={kycRecord.document_url}
                target="_blank"
                rel="noreferrer"
                className="s8-text-43"
              >
                View Uploaded Document ({kycRecord.document_name || "PAN File"})
              </a>
            )}
          </div>
        </form>
      )}

      {kycError && (
        <div
          className="s8-card-25"
        >
          {kycError}
        </div>
      )}
    </div>
  );
}
