"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import CampaignSettingsTab from "@/app/components/campaign/CampaignSettingsTab";
import { confirmDialog } from "@/lib/confirmDialog";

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
      !(await confirmDialog(
        "Replace everything in Global Settings with the industry-standard preset? Existing campaigns are not affected."
      ))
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
    <div className="s8-div-7">
      <div
        className="s8-bar-10"
      >
        <div>
          <h3 className="s8-heading-3">
            Global Campaign Defaults — Super Admin Only (All Tenants · New Campaigns)
          </h3>
          <p className="s8-text">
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
          className="s8-btn-35"
        >
          {busy ? "Working..." : "Reset to Industry Preset"}
        </button>
      </div>

      {error && (
        <div className="s8-text-36">
          {error}{" "}
          <button type="button" onClick={load} className="s8-btn-36">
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
