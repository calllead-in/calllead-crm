// Recycle Bin helpers: copy leads (with call logs and follow-ups) before they are deleted,
// and put them back on restore. Table: public.deleted_leads (see supabase/fixes/recycle_bin.sql).

const PAGE = 1000;

async function fetchAllByLeadIds(supabase, table, leadIds) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .in("lead_id", leadIds)
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

function groupBy(rows, key) {
  const m = new Map();
  for (const r of rows) {
    const k = String(r[key]);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return m;
}

// Returns { ok: true } or { ok: false, error }. The caller must NOT delete when ok is false.
export async function snapshotLeadsBeforeDelete(supabase, leadIds, actor) {
  try {
    const { data: leads, error } = await supabase.from("leads").select("*").in("id", leadIds);
    if (error) return { ok: false, error: error.message };
    if (!leads?.length) return { ok: true };
    const ids = leads.map((l) => l.id);
    const calls = groupBy(await fetchAllByLeadIds(supabase, "call_logs", ids), "lead_id");
    const follow = groupBy(await fetchAllByLeadIds(supabase, "follow_ups", ids), "lead_id");

    const rows = leads.map((l) => ({
      lead_id: l.id,
      tenant_id: l.tenant_id || null,
      project_id: l.project_id || null,
      lead_name: l.full_name || l.name || l.customer_name || null,
      phone: l.phone || null,
      deleted_by: actor?.id || null,
      deleted_by_name: actor?.full_name || actor?.email || null,
      lead: l,
      call_logs: calls.get(String(l.id)) || [],
      follow_ups: follow.get(String(l.id)) || [],
    }));
    for (let i = 0; i < rows.length; i += 100) {
      const { error: insErr } = await supabase.from("deleted_leads").insert(rows.slice(i, i + 100));
      if (insErr) {
        const missing = /deleted_leads/.test(insErr.message) && /(does not exist|schema cache|relation)/i.test(insErr.message);
        return {
          ok: false,
          error: missing
            ? "Recycle Bin table is missing. Run supabase/fixes/recycle_bin.sql in Supabase once, then try again. Nothing was deleted."
            : `Could not save a backup copy, so nothing was deleted (${insErr.message}).`,
        };
      }
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `Could not save a backup copy, so nothing was deleted (${e?.message || e}).` };
  }
}

// Inserts rows; if the database refuses a column (generated/identity), drops it and retries.
async function upsertRows(supabase, table, rows) {
  if (!rows.length) return { error: null };
  let data = rows;
  for (let attempt = 0; attempt < 8; attempt++) {
    const { error } = await supabase.from(table).upsert(data, { onConflict: "id", ignoreDuplicates: true });
    if (!error) return { error: null };
    const m = /column "?([a-z0-9_]+)"?/i.exec(error.message || "");
    const col = m && m[1];
    const bad = /(generated|non-DEFAULT|can only be updated to DEFAULT|identity)/i.test(error.message || "");
    if (bad && col && data.some((r) => col in r)) {
      data = data.map(({ [col]: _drop, ...rest }) => rest);
      continue;
    }
    return { error };
  }
  return { error: { message: "Too many unsupported columns." } };
}

async function insertIgnoringDuplicates(supabase, table, rows) {
  let failed = 0;
  let firstError = "";
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await upsertRows(supabase, table, rows.slice(i, i + 200));
    if (error) {
      failed += Math.min(200, rows.length - i);
      if (!firstError) firstError = `${table}: ${error.message}`;
    }
  }
  return { failed, firstError };
}

// Restores bin entries. Returns { restored, skipped: [{id, reason}], history_failed }.
export async function restoreFromBin(supabase, entries) {
  const restoredIds = [];
  const skipped = [];
  let historyFailed = 0;
  let historyError = "";

  const projectIds = [...new Set(entries.map((e) => e.project_id).filter(Boolean))];
  const { data: projs } = projectIds.length
    ? await supabase.from("projects").select("id").in("id", projectIds)
    : { data: [] };
  const projectOk = new Set((projs || []).map((p) => String(p.id)));

  const ownerIds = [...new Set(entries.map((e) => e.lead?.assigned_to).filter(Boolean))];
  const { data: owners } = ownerIds.length
    ? await supabase.from("profiles").select("id").in("id", ownerIds)
    : { data: [] };
  const ownerOk = new Set((owners || []).map((p) => String(p.id)));

  for (const e of entries) {
    if (e.project_id && !projectOk.has(String(e.project_id))) {
      skipped.push({ id: e.id, reason: "Its campaign no longer exists." });
      continue;
    }
    const lead = { ...e.lead };
    if (lead.assigned_to && !ownerOk.has(String(lead.assigned_to))) lead.assigned_to = null;
    const { error } = await upsertRows(supabase, "leads", [lead]);
    if (error) {
      skipped.push({ id: e.id, reason: error.message });
      continue;
    }
    for (const t of ["call_logs", "follow_ups"]) {
      const r = await insertIgnoringDuplicates(supabase, t, e[t] || []);
      historyFailed += r.failed;
      if (r.firstError && !historyError) historyError = r.firstError;
    }
    restoredIds.push(e.id);
  }
  if (restoredIds.length) {
    await supabase.from("deleted_leads").update({ restored_at: new Date().toISOString() }).in("id", restoredIds);
  }
  return { restored: restoredIds.length, skipped, history_failed: historyFailed, history_error: historyError };
}
