"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { safeJsonFetch } from "@/lib/crmHelpers";
import {
  isOfficialEmail,
  normalizeTelephonyType,
  validateTelephonyAndPhone,
} from "@/lib/hierarchy";

export default function ProfileSection({
  session,
  profile,
  teamUsers = [],
  onSaved,
  onNotify,
}) {
  const isTenantAdmin = profile?.role === "tenant_admin";

  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [email, setEmail] = useState(profile?.email || "");
  const [role, setRole] = useState(profile?.role || "agent");
  const [reportsTo, setReportsTo] = useState(profile?.reports_to || "");
  const [telephonyType, setTelephonyType] = useState(
    normalizeTelephonyType(profile?.telephony_type)
  );
  const [phoneNumber, setPhoneNumber] = useState(profile?.phone_number || "");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setFullName(profile?.full_name || "");
    setEmail(profile?.email || "");
    setRole(profile?.role || "agent");
    setReportsTo(profile?.reports_to || "");
    setTelephonyType(normalizeTelephonyType(profile?.telephony_type));
    setPhoneNumber(profile?.phone_number || "");
    setPassword("");
  }, [profile]);

  const reportingOptions = useMemo(() => {
    return (teamUsers || []).filter(
      (u) =>
        u.id !== profile?.id &&
        u.is_active !== false &&
        ["tenant_admin", "admin", "supervisor", "team_leader"].includes(u.role)
    );
  }, [teamUsers, profile?.id]);

  const reporterName = useMemo(() => {
    if (!reportsTo) return "Tenant Admin (Direct)";
    const found = (teamUsers || []).find((u) => String(u.id) === String(reportsTo));
    return found ? `${found.full_name || found.email} (${found.role})` : reportsTo;
  }, [reportsTo, teamUsers]);

  async function resolveAuthToken() {
    if (session?.access_token) return session.access_token;
    const { data } = await supabase.auth.getSession();
    if (data?.session?.access_token) return data.session.access_token;
    const { data: refreshed } = await supabase.auth.refreshSession();
    return refreshed?.session?.access_token || "";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg("");

    if (!fullName.trim() || !email.trim()) {
      setErrorMsg("Full name and email are required.");
      return;
    }

    if (role === "tenant_admin") {
      const officialCheck = isOfficialEmail(email);
      if (!officialCheck.valid) {
        setErrorMsg(officialCheck.reason);
        return;
      }
    }

    const telCheck = validateTelephonyAndPhone(telephonyType, phoneNumber);
    if (!telCheck.valid) {
      setErrorMsg(telCheck.error);
      return;
    }

    if (password && password.length < 6) {
      setErrorMsg("New password must be at least 6 characters.");
      return;
    }

    setSaving(true);
    try {
      const token = await resolveAuthToken();
      if (!token) {
        const msg = "Auth session missing! Please sign in again.";
        setErrorMsg(msg);
        onNotify?.(msg);
        return;
      }

      const payload = {
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        telephony_type: telCheck.telephony_type,
        phone_number: telCheck.phone_number,
        ...(isTenantAdmin ? { role, reports_to: reportsTo || null } : {}),
        ...(password ? { password } : {}),
      };

      const res = await safeJsonFetch("/api/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const msg = res.data?.error || "Failed to update profile.";
        setErrorMsg(msg);
        onNotify?.(msg);
        return;
      }

      setPassword("");
      onNotify?.("Profile settings updated and synced.");
      await onSaved?.();
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className="prof-card"
    >
      <div className="prof-bar">
        <div>
          <h3 className="prof-heading">My Profile &amp; Calling Settings</h3>
          <p className="prof-text">
            Changes here sync automatically with your account and Team directory.
          </p>
        </div>
        <span
          className="prof-card-2"
        >
          {profile?.role}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="prof-form">
        <div className="prof-grid">
          <label className="prof-label">
            Full Name
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className="prof-control"
            />
          </label>

          <label className="prof-label">
            Email ID
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="prof-control"
            />
          </label>
        </div>

        <div className="prof-grid">
          <label className="prof-label">
            Role
            {isTenantAdmin ? (
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="prof-control"
              >
                <option value="tenant_admin">tenant_admin</option>
                <option value="supervisor">supervisor</option>
                <option value="team_leader">team_leader</option>
                <option value="agent">agent</option>
              </select>
            ) : (
              <input
                type="text"
                value={role}
                disabled
                className="prof-control-2"
              />
            )}
          </label>

          <label className="prof-label">
            Reports To (User ID)
            {isTenantAdmin ? (
              <select
                value={reportsTo || ""}
                onChange={(e) => setReportsTo(e.target.value)}
                className="prof-control"
              >
                <option value="">Tenant Admin (Top / Direct)</option>
                {reportingOptions.map((mgr) => (
                  <option key={mgr.id} value={mgr.id}>
                    {mgr.full_name || mgr.email} ({mgr.user_id || mgr.role}) — {mgr.role}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={reporterName}
                disabled
                className="prof-control-2"
              />
            )}
          </label>
        </div>

        <div className="prof-grid">
          <label className="prof-label">
            Calling Telephony Option
            <select
              value={telephonyType}
              onChange={(e) => setTelephonyType(e.target.value)}
              className="prof-control"
            >
              <option value="mobile">mobile (Phone optional)</option>
              <option value="simple2call">CallLead calling (Phone mandatory)</option>
            </select>
          </label>

          <label className="prof-label">
            Phone Number{" "}
            {telephonyType === "simple2call" ? (
              <span className="prof-text-2">*</span>
            ) : (
              <span className="prof-text-3">(Optional for mobile)</span>
            )}
            <input
              type="tel"
              placeholder="e.g. 9822334455"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              required={telephonyType === "simple2call"}
              className="prof-control"
            />
          </label>
        </div>

        <label className="prof-label">
          New Password{" "}
          <span className="prof-text-3">
            (Leave blank to keep current password)
          </span>
          <input
            type="password"
            placeholder="Enter new password (min 6 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            className="prof-control"
          />
        </label>

        {errorMsg && (
          <div
            className="prof-card-3"
          >
            {errorMsg}
          </div>
        )}

        <div>
          <button
            type="submit"
            disabled={saving}
            className="prof-btn"
          >
            {saving ? "Saving..." : "Save Profile Changes"}
          </button>
        </div>
      </form>
    </section>
  );
}
