"use client";

import { useEffect, useState } from "react";
import LeadFilterPanel, { FilterChips } from "./LeadFilterPanel";
import { emptyFilters, buildOptions, chipsFor } from "@/lib/leadFilters";
import { DEFAULT_STATUSES } from "@/lib/dispositionConfig";
import { safeJsonFetch } from "@/lib/crmHelpers";

// Loads each campaign's own dispositions, fields and statuses, so the filter
// does not depend on which campaign the portal happens to have open.
export function useCampaignFilterConfig(token, ids) {
  const [config, setConfig] = useState({ dispositions: [], callFields: [], statusesBy: {}, loading: true });
  const key = ids.join(",");
  useEffect(() => {
    if (!token || !key) return undefined;
    let off = false;
    const get = (url) => safeJsonFetch(url, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    Promise.all(key.split(",").map(async (id) => {
      const q = `project_id=${encodeURIComponent(id)}`;
      const [cfg, st] = await Promise.all([get(`/api/call-config?${q}`), get(`/api/campaign-statuses?${q}`)]);
      const tag = (rows) => (rows || []).map((r) => ({ ...r, project_id: id }));
      return {
        id,
        dispositions: tag(cfg?.data?.dispositions),
        callFields: tag(cfg?.data?.call_fields).filter((f) => f.is_displayed !== false),
        statuses: st?.data?.statuses?.length ? st.data.statuses : DEFAULT_STATUSES,
      };
    })).then((rows) => {
      if (off) return;
      setConfig({
        dispositions: rows.flatMap((r) => r.dispositions),
        callFields: rows.flatMap((r) => r.callFields),
        statusesBy: Object.fromEntries(rows.map((r) => [r.id, r.statuses])),
        loading: false,
      });
    });
    return () => { off = true; };
  }, [key, token]);
  return config;
}

// Filter button, panel and chips for the calling queues.
export default function LeadFilterBar({ applied, setApplied, data, users = [], isAgent, children }) {
  const [draft, setDraft] = useState(applied);
  const [open, setOpen] = useState(false);
  const chips = chipsFor(applied, buildOptions({ ...data, filters: applied }), data.campaigns, users);
  const apply = (f) => { setDraft(f); setApplied(f); };
  return (
    <>
      <div className="lf-bar">
        <button type="button" className="cp-btn lf-toggle" aria-expanded={open} onClick={() => { setDraft(applied); setOpen(!open); }}>
          Filter{chips.length ? ` (${chips.length})` : ""}
        </button>
        {children}
      </div>
      {open && (
        <LeadFilterPanel draft={draft} setDraft={setDraft} data={data} users={users} isAgent={isAgent}
          onApply={() => { apply(draft); setOpen(false); }} onClear={() => apply(emptyFilters)} onClose={() => setOpen(false)} />
      )}
      <FilterChips chips={chips} onClear={() => apply(emptyFilters)} onRemove={(patch) => apply({ ...applied, ...patch })} />
    </>
  );
}
