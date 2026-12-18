"use client";

import { useRef, useState } from "react";
import { exportCampaignCsv } from "@/lib/campaignCsv";

// "Download CSV" for one campaign: every prospect the signed-in user may see, with call-related fields.
export default function CampaignDownloadButton({ session, campaign, callFields = [], teamUsers = [], selectedTenantScope = "", isSuperAdmin = false, onNotify }) {
  const [state, setState] = useState(null); // { done, total }
  const cancelRef = useRef(false);

  async function run() {
    if (!session?.access_token || !campaign?.id) return;
    cancelRef.current = false;
    setState({ done: 0, total: 0 });
    const params = new URLSearchParams({ project_id: String(campaign.id) });
    if (isSuperAdmin && selectedTenantScope) params.set("tenant_id", String(selectedTenantScope));
    const userById = {};
    for (const u of teamUsers || []) userById[u.id] = u;
    try {
      const r = await exportCampaignCsv({
        token: session.access_token,
        params,
        callFields,
        userById,
        campaignName: campaign.name || "campaign",
        hiddenProjectIds: campaign.hide_phone_numbers ? new Set([String(campaign.id)]) : null,
        cancelRef,
        onProgress: (done, total) => setState({ done, total }),
      });
      if (r.ok) {
        onNotify?.(
          r.truncated
            ? `Downloaded the first ${r.count} of ${r.total} prospects. Use filters in Prospects for the rest.`
            : `Downloaded ${r.count} prospect(s) from "${campaign.name}".`
        );
      } else {
        onNotify?.(r.cancelled ? `Download cancelled after ${r.count} prospect(s).` : `Download failed: ${r.error}`);
      }
    } catch (e) {
      onNotify?.(`Download failed: ${e?.message || "network error"}`);
    } finally {
      setState(null);
    }
  }

  if (state) {
    return (
      <span style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 13 }}>
        Preparing CSV… {state.done}{state.total ? ` / ${state.total}` : ""}
        <button type="button" className="cp-btn" onClick={() => { cancelRef.current = true; }}>Cancel</button>
      </span>
    );
  }
  return (
    <button type="button" className="cp-btn" onClick={run}>
      Download CSV
    </button>
  );
}
