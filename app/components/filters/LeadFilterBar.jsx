"use client";

import { useEffect, useState } from "react";
import LeadFilterPanel, { FilterChips } from "./LeadFilterPanel";
import { emptyFilters, buildOptions, chipsFor } from "@/lib/leadFilters";
import { DEFAULT_STATUSES } from "@/lib/dispositionConfig";
import { safeJsonFetch } from "@/lib/crmHelpers";

// Configured statuses of several campaigns: { campaignId: [status] }.
export function useStatusesBy(token, ids) {
  const [by, setBy] = useState({});
  const key = ids.join(",");
  useEffect(() => {
    if (!token || !key) return undefined;
    let off = false;
    Promise.all(key.split(",").map(async (id) => {
      const res = await safeJsonFetch(`/api/campaign-statuses?project_id=${encodeURIComponent(id)}`, {
        cache: "no-store", headers: { Authorization: `Bearer ${token}` },
      }).catch(() => null);
      return [id, res?.data?.statuses?.length ? res.data.statuses : DEFAULT_STATUSES];
    })).then((rows) => { if (!off) setBy(Object.fromEntries(rows)); });
    return () => { off = true; };
  }, [key, token]);
  return by;
}

// Filter button, panel and chips for the calling queues.
export default function LeadFilterBar({ applied, setApplied, data, users = [], isAgent }) {
  const [draft, setDraft] = useState(applied);
  const [open, setOpen] = useState(false);
  const chips = chipsFor(applied, buildOptions({ ...data, filters: applied }), data.campaigns, users);
  const apply = (f) => { setDraft(f); setApplied(f); };
  return (
    <>
      <div>
        <button type="button" className="cp-btn lf-toggle" aria-expanded={open} onClick={() => { setDraft(applied); setOpen(!open); }}>
          Filter{chips.length ? ` (${chips.length})` : ""}
        </button>
      </div>
      {open && (
        <LeadFilterPanel draft={draft} setDraft={setDraft} data={data} users={users} isAgent={isAgent}
          onApply={() => { apply(draft); setOpen(false); }} onClear={() => apply(emptyFilters)} onClose={() => setOpen(false)} />
      )}
      <FilterChips chips={chips} onClear={() => apply(emptyFilters)} onRemove={(patch) => apply({ ...applied, ...patch })} />
    </>
  );
}
