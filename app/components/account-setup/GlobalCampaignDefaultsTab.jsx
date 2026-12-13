"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import CampaignSettingsTab from "@/app/components/campaign/CampaignSettingsTab";

// Global Settings (Super Admin). This is the SAME screen tenants use inside a
// campaign (Lead Status, Disposition, Campaign Field, Create Form, WhatsApp /
// SMS / Email Templates), pointed at a hidden "global" record. Every change
// saves immediately. New campaigns copy from it when they are created, and
// tenant admins can edit their own copy later.

export default function GlobalCampaignDefaultsTab({
  session,
  profile,
  isSuperAdmin,
  isActive,
  onNotify,
}) {
  const [info, setInfo] = useState(null); // { id, tenant_id }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const started = useRef(false);

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${session?.access_token || ""}`,
    }),
    [session?.access_token]
  );

  const applyPreset = useCallback(async () => {
    const res = await safeJsonFetch("/api/call-config", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ scope: "global_apply_preset" }),
    });
    if (!res.ok) throw new Error(res.data?.error || "Could not load the industry preset.");
    return res.data;
  }, [authHeaders]);

  const fetchInfo = useCallback(
    () =>
      safeJsonFetch("/api/call-config?scope=global_defaults", {
        cache: "no-store",
        headers: authHeaders(),
      }),
    [authHeaders]
  );

  const load = useCallback(async () => {
    if (!isSuperAdmin || !session?.access_token) return;
    setBusy(true);
    setError("");
    try {
      let res = await fetchInfo();
      if (!res.ok) throw new Error(res.data?.error || "Could not load Global Settings.");
      // First time (or still on the old format): load the industry preset once.
      if (!res.data?.record_id || !res.data?.live) {
        await applyPreset();
        onNotify?.("Loaded the industry-standard preset into Global Settings.");
        res = await fetchInfo();
        if (!res.ok) throw new Error(res.data?.error || "Could not load Global Settings.");
      }
      if (!res.data?.record_id) throw new Error("Global settings record could not be created.");
      setInfo({ id: res.data.record_id, tenant_id: res.data.tenant_id || "" });
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e?.message || "Failed to load Global Settings.");
    } finally {
      setBusy(false);
    }
  }, [isSuperAdmin, session?.access_token, applyPreset, fetchInfo, onNotify]);

  useEffect(() => {
    if (isSuperAdmin && isActive && !started.current) {
      started.current = true;
      load();
    }
  }, [isSuperAdmin, isActive, load]);

  async function handleReset() {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Replace everything in Global Settings with the industry-standard preset? Existing campaigns are not affected."
      )
    )
      return;
    setBusy(true);
    try {
      await applyPreset();
      onNotify?.("Industry preset loaded. New campaigns will use it.");
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e?.message || "Failed to load preset.");
    } finally {
      setBusy(false);
    }
  }

  if (!isSuperAdmin) return null;

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div
        style={{
          padding: 16,
          border: "1px solid #cbd5e1",
          borderRadius: 10,
          background: "#ffffff",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: 16, color: "#0f172a" }}>
            Global Campaign Defaults — Super Admin Only (All Tenants · New Campaigns)
          </h3>
          <p style={{ margin: "3px 0 0", fontSize: 12, color: "#64748b" }}>
            Same screens as a campaign&apos;s settings. Every change saves
            immediately; each new campaign gets a copy of these lead statuses,
            dispositions, forms, templates and fields, and its admin can edit
            them later. Existing campaigns are not changed.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={handleReset}
          style={{
            padding: "8px 12px",
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            background: "#f8fafc",
            color: "#0f172a",
            fontWeight: 700,
            fontSize: 12.5,
            cursor: "pointer",
          }}
        >
          {busy ? "Working..." : "Reset to Industry Preset"}
        </button>
      </div>

      {error && (
        <div style={{ padding: 10, borderRadius: 8, background: "#fef2f2", color: "#991b1b", fontSize: 13 }}>
          {error}{" "}
          <button type="button" onClick={load} style={{ cursor: "pointer" }}>
            Retry
          </button>
        </div>
      )}

      {info?.id && (
        <CampaignSettingsTab
          key={`${info.id}-${version}`}
          globalMode
          session={session}
          profile={profile}
          selectedTenantScope={info.tenant_id}
          campaign={{ id: info.id, name: "Global Defaults", tenant_id: info.tenant_id }}
          canManageCampaign
          onReloadAll={() => {}}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
