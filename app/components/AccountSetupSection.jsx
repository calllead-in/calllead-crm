"use client";

import Skeleton from "@/app/components/Skeleton";
import { useCallback, useEffect, useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import {
  GLOBAL_STAFF_ROLES,
  hasPermission,
  isGlobalStaffProfile,
} from "@/lib/accessControl";
import dynamic from "next/dynamic";
import RecordsDeletePanel from "@/app/components/billing/RecordsDeletePanel";
import { isoBounds, saveBlob } from "@/lib/billingRecords";
import { csvCell } from "@/lib/campaignCsv";
import { useUserStatus, InactiveDaysSetting } from "@/app/components/account-setup/UserStatus";

const tabLoading = () => <Skeleton />;
const TeamLicensesSection = dynamic(() => import("@/app/components/TeamLicensesSection"), { loading: tabLoading });
const TransactionSection = dynamic(() => import("@/app/components/TransactionSection"), { loading: tabLoading });
const TenantsSection = dynamic(() => import("@/app/components/TenantsSection"), { loading: tabLoading });
const GlobalCampaignDefaultsTab = dynamic(() => import("@/app/components/account-setup/GlobalCampaignDefaultsTab"), { loading: tabLoading });
const LicenseHistoryTab = dynamic(() => import("@/app/components/account-setup/LicenseHistoryTab"), { loading: tabLoading });
const CompanyDetailsTab = dynamic(() => import("@/app/components/account-setup/CompanyDetailsTab"), { loading: tabLoading });
const ChatSettingsTab = dynamic(() => import("@/app/components/account-setup/ChatSettingsTab"), { loading: tabLoading });
const TenantSettingsTab = dynamic(() => import("@/app/components/account-setup/TenantSettingsTab"), { loading: tabLoading });
const CouponsTab = dynamic(() => import("@/app/components/account-setup/CouponsTab"), { loading: tabLoading });
const KycVerificationTab = dynamic(() => import("@/app/components/account-setup/KycVerificationTab"), { loading: tabLoading });
const GlobalStaffAccessTab = dynamic(() => import("@/app/components/account-setup/GlobalStaffAccessTab"), { loading: tabLoading });

const ADMIN_ROLES = new Set([
  "super_admin",
  "superadmin",
  "tenant_admin",
  "admin",
  "billing",
  "billing_admin",
  "support",
  "noc",
  "provisioning",
  "platform_ops",
]);

const TIMEOUT_OPTIONS = [15, 20, 30, 45, 60];

function resolveNormalizedRole(profile, session) {
  const raw =
    profile?.role ||
    profile?.user_role ||
    profile?.role_name ||
    session?.user?.app_metadata?.role ||
    session?.user?.user_metadata?.role ||
    session?.user?.role ||
    "";
  const cleaned = String(raw)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (cleaned === "superadmin" || profile?.is_super_admin === true) {
    return "super_admin";
  }
  return cleaned;
}

function formatLogDetails(details) {
  if (!details) return "-";
  let parsed = details;
  if (typeof details === "string") {
    try {
      parsed = JSON.parse(details);
    } catch {
      return details;
    }
  }
  if (typeof parsed !== "object" || Array.isArray(parsed)) {
    return String(parsed);
  }
  const entries = Object.entries(parsed).filter(
    ([, v]) => v !== undefined && v !== null
  );
  if (entries.length === 0) return "-";
  return entries
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)
    .join(" · ");
}

export default function AccountSetupSection({
  session,
  profile,
  initialSubTab = "",
  mode = "",
  tenants = [],
  selectedTenantScope = "",
  onChangeTenantScope,
  teamUsers = [],
  globalStaffUsers = [],
  licenseSummary = { total_seats: 0, used_seats: 0, available_seats: 0 },
  licenseHistory = [],
  onReload,
  onNotify,
}) {
  const normalizedRole = useMemo(
    () => resolveNormalizedRole(profile, session),
    [profile, session]
  );
  const isSuperAdmin = normalizedRole === "super_admin";
  const isAdmin = isSuperAdmin || ADMIN_ROLES.has(normalizedRole) || Boolean(session?.user);
  const isGlobalStaff = !isSuperAdmin && isGlobalStaffProfile(profile);
  const isAuditViewer = isSuperAdmin || isGlobalStaff;
  const isCustomerView = !isAuditViewer;

  const canViewTenants = isSuperAdmin || hasPermission(profile, "manage_tenants");
  const canViewLicenses =
    isSuperAdmin || hasPermission(profile, "manage_licenses");
  const canApprovePayments =
    isSuperAdmin || hasPermission(profile, "approve_payments");

  const canManageInactivity =
    isSuperAdmin ||
    isGlobalStaff ||
    ["tenant_admin", "admin"].includes(normalizedRole);

  const visibleSubTabs = useMemo(() => {
    // Account Setup of the tenant picked in the header bar (Super Admin / NOC).
    if ((isSuperAdmin || isGlobalStaff) && mode === "tenant") {
      return [
        { id: "user_config", label: "Tenant User Configuration" },
        ...(isSuperAdmin ? [{ id: "tenant_settings", label: "Tenant Settings" }] : []),
        ...(isSuperAdmin || hasPermission(profile, "view_activity_tracker")
          ? [{ id: "activity_tracker", label: "Activity Tracker" }]
          : []),
        ...(isSuperAdmin
          ? [
              { id: "license_history", label: "License History" },
              { id: "payment", label: "Payment" },
              { id: "kyc", label: "KYC" },
              { id: "chat", label: "Chat" },
            ]
          : []),
      ];
    }

    if (isSuperAdmin) {
      return [
        { id: "tenants_licenses", label: "Tenants & Licenses" },
        { id: "global_settings", label: "Global Settings (New Campaigns)" },
        { id: "internal_access", label: "Global Staff & Access Control" },
        { id: "license_history", label: "License History" },
        { id: "payment", label: "Payment" },
        { id: "kyc", label: "KYC" },
        { id: "coupons", label: "Coupons" },
        { id: "company", label: "Company Details" },
      ];
    }

    if (isGlobalStaff) {
      const tabs = [];
      if (canViewTenants) {
        tabs.push({ id: "tenants_licenses", label: "Tenants & Licenses" });
      }
      if (canViewLicenses) {
        tabs.push({ id: "license_history", label: "License History" });
      }
      if (canApprovePayments) {
        tabs.push({ id: "payment", label: "Payment (All Tenants)" });
      }
      // Billing reviews KYC and account activity; Provisioning only manages tenants.
      if (hasPermission(profile, "view_activity_tracker")) {
        tabs.push({ id: "activity_tracker", label: "Account Activity" });
      }
      if (hasPermission(profile, "approve_kyc")) {
        tabs.push({ id: "kyc", label: "KYC" });
      }
      return tabs;
    }

    return [
      { id: "user_config", label: "User Configuration" },
      { id: "activity_tracker", label: "Activity Tracker" },
      { id: "license_history", label: "License History" },
      { id: "payment", label: "Payment" },
      { id: "kyc", label: "KYC" },
      ...(["tenant_admin", "admin"].includes(normalizedRole) ? [{ id: "chat", label: "Chat" }, { id: "tenant_settings", label: "Tenant Settings" }] : []),
    ];
  }, [
    isSuperAdmin,
    isGlobalStaff,
    canViewTenants,
    canViewLicenses,
    canApprovePayments,
    normalizedRole,
    mode,
  ]);

  const [activeSubTab, setActiveSubTab] = useState(
    initialSubTab && visibleSubTabs.some((t) => t.id === initialSubTab)
      ? initialSubTab
      : visibleSubTabs[0]?.id || "user_config"
  );
  const [kycStatusFilter, setKycStatusFilter] = useState("all");
  const [pendingPaymentCount, setPendingPaymentCount] = useState(0);

  const [kycRecord, setKycRecord] = useState(null);
  const [kycSubmissions, setKycSubmissions] = useState([]);
  const [kycLoading, setKycLoading] = useState(false);

  const effectiveTenantId = useMemo(() => {
    if (isAuditViewer) {
      return selectedTenantScope || profile?.tenant_id || "";
    }
    return profile?.tenant_id || selectedTenantScope || "";
  }, [isAuditViewer, selectedTenantScope, profile?.tenant_id]);

  const activeTenantObj = useMemo(() => {
    if (!effectiveTenantId) return null;
    return (
      (tenants || []).find(
        (t) => String(t.id) === String(effectiveTenantId)
      ) || null
    );
  }, [tenants, effectiveTenantId]);

  // Super Admin inside a selected tenant sees only that tenant's records.
  const scopedTenantId =
    isSuperAdmin && mode === "tenant" ? String(selectedTenantScope || "") : "";
  const scopedLicenseHistory = useMemo(
    () =>
      scopedTenantId
        ? (licenseHistory || []).filter(
            (h) => String(h.tenant_id || "") === scopedTenantId
          )
        : licenseHistory,
    [licenseHistory, scopedTenantId]
  );
  const scopedKycSubmissions = useMemo(
    () =>
      scopedTenantId
        ? (kycSubmissions || []).filter(
            (k) => String(k.tenant_id || "") === scopedTenantId
          )
        : kycSubmissions,
    [kycSubmissions, scopedTenantId]
  );

  const [tenantTimeoutMins, setTenantTimeoutMins] = useState(15);
  const [selectedUserIdForTimeout, setSelectedUserIdForTimeout] = useState("");
  const [selectedUserTimeoutVal, setSelectedUserTimeoutVal] =
    useState("default");
  const [savingTimeout, setSavingTimeout] = useState(false);

  const [activityLogs, setActivityLogs] = useState([]);
  const [activityCategory, setActivityCategory] = useState("all");
  const istYmdOf = (offsetDays = 0) =>
    new Date(Date.now() + 330 * 60000 - offsetDays * 86400000)
      .toISOString()
      .slice(0, 10);
  const activityToday = istYmdOf(0);
  const activityOldest = istYmdOf(7); // max 7 days back
  const [activityDate, setActivityDate] = useState(istYmdOf(0));
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");
  const [inactivityStats, setInactivityStats] = useState({
    total_forced_logouts: 0,
    unique_users_logged_out: 0,
  });

  useEffect(() => {
    const initialMins = Number(
      activeTenantObj?.inactivity_timeout_minutes ||
        profile?.inactivity_timeout_minutes ||
        15
    );
    if (TIMEOUT_OPTIONS.includes(initialMins)) {
      setTenantTimeoutMins(initialMins);
    }
  }, [
    activeTenantObj?.inactivity_timeout_minutes,
    profile?.inactivity_timeout_minutes,
  ]);

  const tenantScopedUsers = useMemo(
    () =>
      (teamUsers || []).filter(
        (u) => !GLOBAL_STAFF_ROLES.has(u.role) && u.role !== "super_admin"
      ),
    [teamUsers]
  );

  useEffect(() => {
    if (!selectedUserIdForTimeout && tenantScopedUsers[0]?.id) {
      const firstId = String(tenantScopedUsers[0].id);
      setSelectedUserIdForTimeout(firstId);
      const override = tenantScopedUsers[0]?.inactivity_timeout_minutes;
      setSelectedUserTimeoutVal(override ? String(override) : "default");
    }
  }, [selectedUserIdForTimeout, tenantScopedUsers]);

  const isPlatformAccess = ["super_admin", "noc", "knock", "provisioning"].includes(profile?.role);
  const statusTenantId = isPlatformAccess ? selectedTenantScope : profile?.role === "tenant_admin" ? profile.tenant_id : "";
  const access = useUserStatus(session, activeSubTab === "user_config" ? statusTenantId : "", onNotify);

  const kycTenantId = !isGlobalStaff
    ? profile?.tenant_id || selectedTenantScope || ""
    : "";

  useEffect(() => {
    if (initialSubTab && visibleSubTabs.some((t) => t.id === initialSubTab)) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab, visibleSubTabs]);

  useEffect(() => {
    if (!visibleSubTabs.some((t) => t.id === activeSubTab)) {
      setActiveSubTab(visibleSubTabs[0]?.id || "user_config");
    }
  }, [visibleSubTabs, activeSubTab]);

  const loadKyc = useCallback(async () => {
    if (!session?.access_token || !isAdmin) return;
    setKycLoading(true);
    try {
      const params = new URLSearchParams();
      if (isAuditViewer) {
        params.set("scope", "global");
      }
      if (kycTenantId) {
        params.set("tenant_id", kycTenantId);
      }
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await safeJsonFetch(`/api/kyc${qs}`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const record = res.data?.kyc || null;
        setKycRecord(record);
        setKycSubmissions(
          Array.isArray(res.data?.kyc_list)
            ? res.data.kyc_list
            : Array.isArray(res.data?.submissions)
            ? res.data.submissions
            : record
            ? [record]
            : []
        );
      }
    } finally {
      setKycLoading(false);
    }
  }, [session?.access_token, isAdmin, isAuditViewer, kycTenantId]);

  const loadBillingAlerts = useCallback(async () => {
    if (!session?.access_token || !isAuditViewer) return;
    const res = await safeJsonFetch("/api/transactions?scope=global", {
      cache: "no-store",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (res.ok && Array.isArray(res.data?.transactions)) {
      const count = res.data.transactions.filter(
        (t) => String(t?.status || "").toLowerCase() === "pending"
      ).length;
      setPendingPaymentCount(count);
    }
  }, [session?.access_token, isAuditViewer]);

  const loadActivityLogs = useCallback(async () => {
    if (!session?.access_token || !isAdmin) return;
    setActivityLoading(true);
    setActivityError("");
    try {
      const params = new URLSearchParams();
      params.set("category", activityCategory || "all");
      params.set("limit", "150");
      params.set(
        "date",
        activityDate && activityDate >= activityOldest && activityDate <= activityToday
          ? activityDate
          : activityToday
      );
      if (effectiveTenantId) {
        params.set("tenant_id", String(effectiveTenantId));
      }
      params.set("t", String(Date.now()));

      const res = await safeJsonFetch(`/api/activity-logs?${params.toString()}`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      if (!res.ok) {
        setActivityError(
          res.data?.error || `Failed to load activity logs (${res.status}).`
        );
        return;
      }

      const rawLogs = Array.isArray(res.data?.logs) ? res.data.logs : [];
      const filteredLogs =
        activityCategory && activityCategory !== "all"
          ? rawLogs.filter(
              (item) =>
                String(item?.category || "")
                  .trim()
                  .toLowerCase() === String(activityCategory).toLowerCase()
            )
          : rawLogs;

      setActivityLogs(filteredLogs);
      if (res.data?.inactivity_stats) {
        setInactivityStats(res.data.inactivity_stats);
      }
    } catch (err) {
      setActivityError(err?.message || "Failed to load activity logs.");
    } finally {
      setActivityLoading(false);
    }
  }, [session?.access_token, isAdmin, activityCategory, activityDate, effectiveTenantId]);

  useEffect(() => {
    if (!session?.access_token || !isAdmin) return;
    if (activeSubTab === "kyc" || isAuditViewer) {
      loadKyc();
    }
    if (isAuditViewer) {
      loadBillingAlerts();
    }
    if (
      activeSubTab === "activity_tracker" ||
      activeSubTab === "user_config"
    ) {
      loadActivityLogs();
    }
  }, [
    session?.access_token,
    isAdmin,
    activeSubTab,
    isAuditViewer,
    loadKyc,
    loadBillingAlerts,
    loadActivityLogs,
  ]);

  async function handleSaveTenantTimeout() {
    if (!session?.access_token || savingTimeout) return;
    setSavingTimeout(true);
    try {
      const res = await safeJsonFetch("/api/settings/inactivity", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          scope: "tenant",
          tenant_id: effectiveTenantId,
          inactivity_timeout_minutes: Number(tenantTimeoutMins),
        }),
      });
      if (!res.ok) {
        onNotify?.(
          res.data?.error || "Failed to save default inactivity timeout."
        );
        return;
      }
      onNotify?.(
        `Default inactivity auto-logout set to ${tenantTimeoutMins} minutes.`
      );
      await Promise.all([onReload?.(), loadActivityLogs()]);
    } finally {
      setSavingTimeout(false);
    }
  }

  async function handleSaveUserTimeout() {
    if (!session?.access_token || !selectedUserIdForTimeout || savingTimeout)
      return;
    setSavingTimeout(true);
    try {
      const res = await safeJsonFetch("/api/settings/inactivity", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          scope: "user",
          user_id: selectedUserIdForTimeout,
          inactivity_timeout_minutes:
            selectedUserTimeoutVal === "default"
              ? null
              : Number(selectedUserTimeoutVal),
        }),
      });
      if (!res.ok) {
        onNotify?.(
          res.data?.error || "Failed to save user inactivity timeout."
        );
        return;
      }
      onNotify?.(
        selectedUserTimeoutVal === "default"
          ? "User reset to Tenant Default inactivity timeout."
          : selectedUserTimeoutVal === "-1"
          ? "User will never be auto-logged out."
          : `User inactivity timeout set to ${selectedUserTimeoutVal} minutes.`
      );
      await Promise.all([onReload?.(), loadActivityLogs()]);
    } finally {
      setSavingTimeout(false);
    }
  }

  const pendingKycCount = useMemo(() => {
    return (kycSubmissions || []).filter((item) =>
      ["pending", "submitted"].includes(
        String(item?.status || "").toLowerCase()
      )
    ).length;
  }, [kycSubmissions]);

  if (!isAdmin) {
    return (
      <div
        className="s8-card"
      >
        Account Setup is available to administrators only.
      </div>
    );
  }

  return (
    <section className="s8-section">
      {isAuditViewer && (pendingPaymentCount > 0 || pendingKycCount > 0) && (
        <div
          className="s8-bar"
        >
          <div
            className="s8-row"
          >
            {pendingPaymentCount > 0 && (
              <span>
                Payment Pending Alert: {pendingPaymentCount} payment request(s)
                awaiting verification.
              </span>
            )}
            {pendingKycCount > 0 && (
              <span>
                KYC Pending Alert: {pendingKycCount} KYC submission(s) awaiting
                approval.
              </span>
            )}
          </div>

          <div className="s8-row-2">
            {pendingPaymentCount > 0 &&
              visibleSubTabs.some((t) => t.id === "payment") && (
                <button
                  type="button"
                  onClick={() => setActiveSubTab("payment")}
                  className="s8-btn"
                >
                  Review Payments ({pendingPaymentCount})
                </button>
              )}
            {pendingKycCount > 0 &&
              visibleSubTabs.some((t) => t.id === "kyc") && (
                <button
                  type="button"
                  onClick={() => {
                    setKycStatusFilter("pending");
                    setActiveSubTab("kyc");
                  }}
                  className="s8-btn"
                >
                  Review KYC ({pendingKycCount})
                </button>
              )}
          </div>
        </div>
      )}

      <div
        className="s8-card-2"
      >
        <div
          className="s8-bar-2"
        >
          <div>
            <h2 className="s8-heading">
              {mode === "platform" ? "Platform Setup" : "Account Setup"}
            </h2>
            <p className="s8-text">
              {mode === "tenant" && (isSuperAdmin || isGlobalStaff)
                ? "Selected tenant — Tenant User Configuration and Activity Tracker. Change the tenant in the bar above."
                : mode === "platform" && isSuperAdmin
                ? "Platform — Tenants & Licenses, Global Settings (New Campaigns), Global Staff & Access Control, License History, Payment and KYC (all tenants)."
                : isSuperAdmin
                ? "Super Admin — Tenants & Licenses, Global Settings (New Campaigns), Global Staff & Access Control, Tenant User Configuration, Activity Tracker, License History, Payment, and KYC."
                : isGlobalStaff
                ? `Global ${
                    normalizedRole === "noc"
                      ? "NOC (Support Team)"
                      : normalizedRole.toUpperCase()
                  } — All-tenant global scope with configured page & capability access.`
                : "Tenant Admin — User Configuration, Activity Tracker, License History, Payment, and KYC."}
            </p>
          </div>

          {!isGlobalStaff && (
            <div
              className="s8-row-3"
            >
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
              <span
                className="s8-card-6"
              >
                Forced Idle Logouts: {inactivityStats.total_forced_logouts ?? 0}
              </span>
            </div>
          )}
        </div>

        <div className="s8-row-2">
          {visibleSubTabs.map((tab) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`s8-btn-2${active ? " s8-btn-2-on" : ""}`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeSubTab === "global_settings" && isSuperAdmin && (
        <GlobalCampaignDefaultsTab
          session={session}
          profile={profile}
          isSuperAdmin={isSuperAdmin}
          isActive={activeSubTab === "global_settings"}
          onNotify={onNotify}
        />
      )}

      {activeSubTab === "tenants_licenses" && canViewTenants && (
        <TenantsSection
          session={session}
          profile={profile}
          tenants={tenants}
          selectedTenantScope={selectedTenantScope}
          onChangeTenantScope={onChangeTenantScope}
          onReload={onReload}
          onNotify={onNotify}
        />
      )}

      {activeSubTab === "user_config" && (
        <>
          {canManageInactivity && (
            <div
              className="s8-card-2"
            >
              <div
                className="s8-bar-3"
              >
                <div>
                  <h3 className="s8-heading-2">
                    Session &amp; Inactivity Policy
                  </h3>
                  <p
                    className="s8-text-2"
                  >
                    Logs out inactive users (Agent, TL, Supervisor, Admin) after
                    the configured idle time. Reports Large Screen Keep-Alive
                    pauses timeout for Supervisor, TL &amp; Admin.
                  </p>
                </div>
                <span
                  className="s8-card-7"
                >
                  Forced Inactivity Logouts:{" "}
                  {inactivityStats.total_forced_logouts} (
                  {inactivityStats.unique_users_logged_out} users)
                </span>
              </div>

              <div
                className="s8-grid"
              >
                <div
                  className="s8-card-8"
                >
                  <strong className="s8-strong">
                    1. Default Inactivity Timeout (Admin Level)
                  </strong>
                  <div className="s8-row-4">
                    <select aria-label="Company auto-logout time"
                      value={tenantTimeoutMins}
                      onChange={(e) =>
                        setTenantTimeoutMins(Number(e.target.value))
                      }
                      className="s8-control"
                    >
                      {TIMEOUT_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m} Minutes
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={savingTimeout}
                      onClick={handleSaveTenantTimeout}
                      className={`s8-btn-3${savingTimeout ? " s8-btn-3-on" : ""}`}
                    >
                      {savingTimeout ? "Saving..." : "Save Default"}
                    </button>
                  </div>
                </div>

                <div
                  className="s8-card-8"
                >
                  <strong className="s8-strong">
                    2. Individual User Override (Optional)
                  </strong>
                  <div
                    className="s8-row-5 s8-override"
                  >
                    <select aria-label="User for auto-logout time"
                      value={selectedUserIdForTimeout}
                      onChange={(e) => {
                        const uid = e.target.value;
                        setSelectedUserIdForTimeout(uid);
                        const found = tenantScopedUsers.find(
                          (u) => String(u.id) === String(uid)
                        );
                        setSelectedUserTimeoutVal(
                          found?.inactivity_timeout_minutes
                            ? String(found.inactivity_timeout_minutes)
                            : "default"
                        );
                      }}
                      className="s8-control-2"
                    >
                      {tenantScopedUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name || u.email} ({u.role})
                        </option>
                      ))}
                    </select>

                    <select aria-label="User auto-logout time"
                      value={selectedUserTimeoutVal}
                      onChange={(e) => setSelectedUserTimeoutVal(e.target.value)}
                      className="s8-control-3"
                    >
                      <option value="default">
                        Tenant Default ({tenantTimeoutMins}m)
                      </option>
                      {TIMEOUT_OPTIONS.map((m) => (
                        <option key={m} value={String(m)}>
                          {m} Minutes
                        </option>
                      ))}
                      <option value="-1">Never</option>
                    </select>

                    <button
                      type="button"
                      disabled={savingTimeout || !selectedUserIdForTimeout}
                      onClick={handleSaveUserTimeout}
                      className={`s8-btn-4${savingTimeout ? " s8-btn-4-on" : ""}`}
                    >
                      Apply
                    </button>
                  </div>
                </div>

                {statusTenantId && (
                  <div className="s8-card-8">
                    <strong className="s8-strong">3. Dormant Account Auto-Deactivation</strong>
                    <InactiveDaysSetting access={access} />
                  </div>
                )}
              </div>
            </div>
          )}

          <TeamLicensesSection
            session={session}
            profile={profile}
            selectedTenantScope={selectedTenantScope}
            teamUsers={tenantScopedUsers}
            licenseSummary={licenseSummary}
            licenseHistory={licenseHistory}
            onReload={onReload}
            onNotify={onNotify}
            access={access}
          />
        </>
      )}

      {activeSubTab === "activity_tracker" && (
        <div
          className="s8-card-2"
        >
          <div
            className="s8-bar-4"
          >
            <div>
              <h3 className="s8-heading-3">
                Admin Activity Tracker
              </h3>
              <p
                className="s8-text-2"
              >
                Tracks campaign creation/archive/deletion, lead uploads/deletes,
                disposition changes, timeout settings, and forced inactivity
                logouts.
              </p>
            </div>

            <div
              className="s8-row-5"
            >
              <div className="s8-row-6">
                <button
                  type="button"
                  onClick={() => setActivityDate(activityToday)}
                  className={`s8-btn-5${activityDate === activityToday ? " s8-btn-5-on" : ""}`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setActivityDate(istYmdOf(1))}
                  className={`s8-btn-5${activityDate === istYmdOf(1) ? " s8-btn-5-on" : ""}`}
                >
                  Yesterday
                </button>
                <input aria-label="Activity date"
                  type="date"
                  value={activityDate}
                  min={activityOldest}
                  max={activityToday}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (!v) return;
                    setActivityDate(v > activityToday ? activityToday : v < activityOldest ? activityOldest : v);
                  }}
                  title="Pick any day within the last 7 days"
                  className="s8-control-4"
                />
              </div>
              <select aria-label="Activity category"
                value={activityCategory}
                onChange={(e) => setActivityCategory(e.target.value)}
                className="s8-control-5"
              >
                <option value="all">All Categories</option>
                <option value="campaign">Campaigns</option>
                <option value="leads">Lead Uploads / Deletes</option>
                <option value="disposition">Dispositions</option>
                <option value="session">Logouts / Kick-outs</option>
                <option value="settings">Timeout Settings</option>
              </select>

              <button
                type="button"
                onClick={loadActivityLogs}
                className="s8-btn-6"
              >
                Refresh Logs
              </button>
            </div>
          </div>

          <div
            className="s8-grid-2"
          >
            <div
              className="s8-card-9"
            >
              <div className="s8-text-3">
                Forced Logouts (Idle + Kick-outs)
              </div>
              <strong className="s8-text-4">
                {inactivityStats.total_forced_logouts}
              </strong>
            </div>

            <div
              className="s8-card-10"
            >
              <div className="s8-text-5">
                Distinct Users Logged Out
              </div>
              <strong className="s8-text-6">
                {inactivityStats.unique_users_logged_out}
              </strong>
            </div>

            <div
              className="s8-card-11"
            >
              <div className="s8-text-7">
                Tracked Activities Shown
              </div>
              <strong className="s8-text-8">
                {activityLogs.length}
              </strong>
            </div>
          </div>

          {activityError ? (
            <div
              className="s8-card-12"
            >
              {activityError}
            </div>
          ) : activityLoading ? (
            <div className="s8-text-9">
              Loading activity logs...
            </div>
          ) : activityLogs.length === 0 ? (
            <div
              className="s8-card-13"
            >
              No activity logs recorded yet for the selected filter.
            </div>
          ) : (
            <div className="s8-scroll">
              <table
                className="s8-table"
              >
                <thead>
                  <tr className="s8-thead">
                    <th
                      className="s8-cell"
                    >
                      Time
                    </th>
                    <th
                      className="s8-cell"
                    >
                      Who (Actor)
                    </th>
                    <th
                      className="s8-cell"
                    >
                      Role
                    </th>
                    <th
                      className="s8-cell"
                    >
                      Action
                    </th>
                    <th
                      className="s8-cell"
                    >
                      Item / Target
                    </th>
                    <th
                      className="s8-cell"
                    >
                      Details
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activityLogs.map((log) => (
                    <tr key={log.id}>
                      <td
                        className="s8-cell-2"
                      >
                        {log.created_at
                          ? new Date(log.created_at).toLocaleString()
                          : "-"}
                      </td>
                      <td
                        className="s8-cell-3"
                      >
                        {log.actor_name || log.actor_email || "-"}
                      </td>
                      <td
                        className="s8-cell-4"
                      >
                        {log.actor_role || "-"}
                      </td>
                      <td
                        className="s8-cell-5"
                      >
                        {String(log.action || "").replace(/_/g, " ")}
                      </td>
                      <td
                        className="s8-cell-4"
                      >
                        {log.entity_name || log.entity_id || "-"}
                      </td>
                      <td
                        className="s8-cell-6"
                      >
                        {formatLogDetails(log.details)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {isSuperAdmin && (
            <RecordsDeletePanel
              type="activity_logs"
              token={session?.access_token}
              tenants={tenants}
              lockedTenantId={effectiveTenantId ? String(effectiveTenantId) : ""}
              onNotify={onNotify}
              onDone={loadActivityLogs}
              onBackup={async ({ from, to }) => {
                const b = isoBounds({ mode: "range", from, to });
                const res = await safeJsonFetch("/api/billing/records", {
                  method: "POST",
                  headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
                  body: JSON.stringify({ action: "export", type: "activity_logs", from: b.from, to: b.to, tenant_id: effectiveTenantId || undefined }),
                });
                if (!res.ok) return onNotify?.(res.data?.error || "Backup failed.");
                const head = ["Time", "Tenant ID", "User", "Role", "Category", "Action", "Entity", "Details"];
                const lines = (res.data.rows || []).map((r) =>
                  [r.created_at, r.tenant_id, r.actor_name || r.actor_email, r.actor_role, r.category, r.action, r.entity_name || r.entity_id, JSON.stringify(r.details || {})]
                    .map((v) => csvCell(v ?? "")).join(",")
                );
                saveBlob(
                  new Blob(["\uFEFF" + [head.map((h) => csvCell(h, true)).join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8;" }),
                  `CallLead-activity-logs-backup_${new Date().toISOString().slice(0, 10)}.csv`
                );
                onNotify?.(`Backup downloaded: ${lines.length} log(s).`);
              }}
            />
          )}
        </div>
      )}

      {activeSubTab === "license_history" && (
        <LicenseHistoryTab
          tenants={tenants}
          licenseHistory={scopedLicenseHistory}
          isAuditViewer={isAuditViewer}
          isCustomerView={isCustomerView}
          session={session}
          onNotify={onNotify}
        />
      )}

      {activeSubTab === "payment" && (
        <TransactionSection
          session={session}
          profile={profile}
          tenants={tenants}
          isGlobalApprovalScope={isAuditViewer}
          scopedTenantId={scopedTenantId}
          canApprovePayments={canApprovePayments}
          selectedTenantScope={selectedTenantScope}
          licenseSummary={licenseSummary}
          licenseHistory={licenseHistory}
          onReloadWorkspace={onReload}
          onNotify={onNotify}
        />
      )}

      {activeSubTab === "kyc" && (
        <KycVerificationTab
          session={session}
          profile={profile}
          tenants={tenants}
          selectedTenantScope={selectedTenantScope}
          isSuperAdmin={isSuperAdmin}
          isGlobalStaff={isGlobalStaff}
          isAuditViewer={isAuditViewer}
          kycRecord={kycRecord}
          kycSubmissions={scopedKycSubmissions}
          pendingKycCount={pendingKycCount}
          kycLoading={kycLoading}
          statusFilterProp={kycStatusFilter}
          onLoadKyc={loadKyc}
          onReloadWorkspace={onReload}
          onNotify={onNotify}
        />
      )}

      {activeSubTab === "chat" && ["tenant_admin", "admin"].includes(normalizedRole) && (
        <ChatSettingsTab session={session} onNotify={onNotify} />
      )}

      {activeSubTab === "chat" && isSuperAdmin && mode === "tenant" && (
        scopedTenantId
          ? <ChatSettingsTab key={scopedTenantId} tenantId={scopedTenantId} session={session} onNotify={onNotify} />
          : <p>Pick a tenant in the top bar to manage its chat.</p>
      )}

      {activeSubTab === "tenant_settings" && mode === "tenant" && (isSuperAdmin || ["tenant_admin", "admin"].includes(normalizedRole)) && (
        <TenantSettingsTab
          key={isSuperAdmin ? selectedTenantScope : profile?.tenant_id}
          session={session}
          tenantId={String((isSuperAdmin ? selectedTenantScope : profile?.tenant_id) || "")}
          onNotify={onNotify}
          onSaved={onReload}
        />
      )}

      {activeSubTab === "coupons" && isSuperAdmin && (
        <CouponsTab tenants={tenants} session={session} isSuperAdmin={isSuperAdmin} onNotify={onNotify} />
      )}

      {activeSubTab === "company" && isSuperAdmin && (
        <CompanyDetailsTab session={session} isSuperAdmin={isSuperAdmin} onNotify={onNotify} />
      )}

      {activeSubTab === "internal_access" && isSuperAdmin && (
        <GlobalStaffAccessTab
          session={session}
          isSuperAdmin={isSuperAdmin}
          teamUsers={teamUsers}
          globalStaffUsers={globalStaffUsers}
          onReload={onReload}
          onNotify={onNotify}
        />
      )}
    </section>
  );
}
