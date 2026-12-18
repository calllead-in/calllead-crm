"use client";

import { useCallback, useEffect, useState } from "react";

const ROLES = new Set(["super_admin", "platform_ops", "billing", "billing_admin"]);

// Banner for platform staff: how many expiring licenses still need a reminder email.
export default function PlatformReminderAlert({ session, profile, onOpen }) {
  const role = String(profile?.role || "").toLowerCase();
  const eligible = ROLES.has(role) && (role === "super_admin" || !profile?.tenant_id);
  const token = session?.access_token || "";
  const [pending, setPending] = useState(0);
  const [hidden, setHidden] = useState(false);

  const load = useCallback(async () => {
    if (!eligible || !token) return;
    try {
      const res = await fetch("/api/license-expiry-reminder", { cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json().catch(() => ({}));
      if (res.ok) setPending(Number(json?.summary?.needs_action || 0));
    } catch {}
  }, [eligible, token]);

  useEffect(() => {
    load();
    const t = setInterval(load, 10 * 60 * 1000);
    window.addEventListener("license-reminders-changed", load);
    return () => { clearInterval(t); window.removeEventListener("license-reminders-changed", load); };
  }, [load]);

  if (!eligible || hidden || pending <= 0) return null;
  return (
    <div className="rm-alert">
      <span>
        🔔 <strong>{pending}</strong> tenant{pending === 1 ? "" : "s"} with a license expiring within 5 days still need a payment reminder.
      </span>
      <span className="rm-alert-actions">
        <button type="button" className="rm-btn" onClick={onOpen}>Review &amp; send</button>
        <button type="button" className="rm-btn rm-btn-ghost" onClick={() => setHidden(true)}>Ignore</button>
      </span>
    </div>
  );
}
