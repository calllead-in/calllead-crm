// One place for lead filter rules (Prospects now; Pending Calls and Dialer next).
import { LEAD_ORIGINS, getLeadSource, getUploadTypeLabel } from "@/lib/leadOrigin";

export const emptyFilters = {
  search: "", contact: "", campaignIds: [], leadType: "all", disposition: "all",
  secondary: "all", status: "all", assignee: "all", source: "",
  createdFrom: "", createdTo: "", calledFrom: "", calledTo: "", dueDate: "",
  fields: {}, uploadType: "all",
};

export const norm = (v) => String(v || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
const pid = (r) => String(r?.project_id || r?.campaign_id || "");

function add(map, label, campaign, spelling = label) {
  const key = norm(label);
  if (!key) return null;
  if (!map.has(key)) map.set(key, { key, label: String(label).trim(), campaigns: new Set(), values: new Set() });
  const o = map.get(key);
  o.values.add(String(spelling).trim());
  if (campaign) o.campaigns.add(campaign);
  return o;
}

const subList = (d) => {
  const raw = d?.secondary_options;
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
  return list.map((s) => (typeof s === "string" ? s : s?.name || s?.label || "").trim()).filter(Boolean);
};

// Options = union of the selected campaigns, each tagged with where it exists.
export function buildOptions({ filters, campaigns, dispositions, statusesBy, callFields }) {
  const ids = campaigns.map((c) => String(c.id));
  const chosen = filters.campaignIds.length ? filters.campaignIds : ids;
  const where = (row) => {
    const p = pid(row);
    if (ids.length === 1) return ids;
    if (!p) return chosen;
    return chosen.includes(p) ? [p] : [];
  };
  const disp = new Map(), status = new Map(), fields = new Map();
  for (const d of dispositions || []) {
    const name = typeof d === "string" ? d : d?.name || d?.disposition || d?.label;
    for (const c of where(d)) {
      const o = add(disp, name, c);
      if (!o) continue;
      o.subs = o.subs || new Map();
      subList(d).forEach((s) => add(o.subs, s, c));
    }
  }
  for (const c of chosen) {
    for (const s of statusesBy[c] || []) {
      const o = add(status, s.name, c);
      if (o) [s.name.toLowerCase(), s.name.toLowerCase().replace(/\s+/g, "_")].forEach((v) => o.values.add(v));
    }
  }
  const base = [["serial_number", "Serial number"], ["amount", "Amount"], ["remark", "Remark"], ["city", "City"]]
    .map(([field_key, label]) => ({ field_key, label }));
  for (const f of [...base, ...(callFields || [])]) {
    if (!f?.field_key) continue;
    for (const c of where(f)) add(fields, f.label || f.field_key, c, f.field_key);
  }
  return { disp, status, fields };
}

export function withCampaignNames(o, campaigns) {
  if (campaigns.length < 2 || !o.campaigns.size) return o.label;
  const only = campaigns.find((c) => o.campaigns.has(String(c.id)));
  return o.campaigns.size === 1 ? `${o.label} (${only?.name})` : `${o.label} (${o.campaigns.size} campaigns)`;
}

// Drop chosen values that the selected campaigns no longer offer.
export function prune(f, opts) {
  const next = { ...f, fields: { ...f.fields } };
  const dropped = [];
  const d = opts.disp.get(f.disposition);
  if (!["all", "__none__"].includes(f.disposition) && !d) { next.disposition = "all"; next.secondary = "all"; dropped.push("disposition"); }
  else if (!["all", "__none__"].includes(f.secondary) && !d?.subs?.has(f.secondary)) { next.secondary = "all"; dropped.push("secondary disposition"); }
  if (f.status !== "all" && !opts.status.has(f.status)) { next.status = "all"; dropped.push("status"); }
  for (const k of Object.keys(next.fields)) if (!opts.fields.has(k)) { delete next.fields[k]; dropped.push("custom field"); }
  return { next, dropped };
}

const dayIso = (day, end) => {
  if (!day) return "";
  const d = new Date(`${day}T${end ? "23:59:59.999" : "00:00:00"}`);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
};

// Turns the chosen keys into the actual spellings and date limits.
export function resolve(f, opts) {
  const d = opts.disp.get(f.disposition);
  const vals = (o, key) => (key === "all" ? [] : key === "__none__" ? ["__none__"] : [...(o?.values || [key])]);
  return {
    disp: vals(d, f.disposition),
    disp2: vals(d?.subs?.get(f.secondary), f.secondary),
    st: vals(opts.status.get(f.status), f.status),
    fields: Object.entries(f.fields).filter(([, v]) => v.trim())
      .map(([k, v]) => ({ keys: [...(opts.fields.get(k)?.values || [])], value: v.trim() })),
    created: [dayIso(f.createdFrom), dayIso(f.createdTo, true)],
    called: [dayIso(f.calledFrom), dayIso(f.calledTo, true)],
    due: [dayIso(f.dueDate), dayIso(f.dueDate, true)],
  };
}

export function addParams(p, f, r) {
  const put = (k, v) => v && p.set(k, v);
  put("q", f.search.trim()); put("contact", f.contact.trim()); put("source", f.source.trim());
  if (f.assignee !== "all") p.set("assignee", f.assignee);
  if (f.uploadType !== "all") p.set("origin", LEAD_ORIGINS.find((o) => o.label === f.uploadType)?.key || "");
  r.disp.forEach((v) => p.append("disp", v));
  r.disp2.forEach((v) => p.append("disp2", v));
  r.st.forEach((v) => p.append("st", v));
  r.fields.forEach((x) => x.keys.length && p.append("cf", `${x.keys.join("|")}:${x.value}`));
  put("created_from", r.created[0]); put("created_to", r.created[1]);
  put("called_from", r.called[0]); put("called_to", r.called[1]);
  put("due_from", r.due[0]); put("due_to", r.due[1]);
  if (f.leadType === "fresh") p.set("fresh", "1");
  if (f.leadType === "followup") p.set("fu", "1");
  if (f.leadType === "overdue") p.set("overdue", "1");
}

// Browser matching (fallback here; main path for the calling queues).
export function matchLead(lead, f, r) {
  const has = (v, n) => String(v || "").toLowerCase().includes(n.trim().toLowerCase());
  const cf = lead.custom_fields || {};
  const time = (v) => (v ? new Date(v).getTime() : null);
  const within = (v, [a, b]) => {
    const t = time(v);
    return (!a || (t !== null && t >= time(a))) && (!b || (t !== null && t <= time(b)));
  };
  const oneOf = (list, v) => !list.length || (list[0] === "__none__" ? !v : list.includes(v));
  if (f.campaignIds.length && !f.campaignIds.includes(String(lead.project_id))) return false;
  if (f.search && ![lead.name, lead.full_name, lead.customer_name, lead.phone, lead.email, cf.serial_number].some((v) => has(v, f.search))) return false;
  const digits = f.contact.replace(/\D/g, "");
  if (f.contact && !has(lead.phone, f.contact) && !has(lead.email, f.contact) && !(digits && String(lead.phone || "").replace(/\D/g, "").includes(digits))) return false;
  if (f.source && !has(getLeadSource(lead), f.source)) return false;
  if (f.uploadType !== "all" && getUploadTypeLabel(lead) !== f.uploadType) return false;
  if (f.assignee !== "all" && (f.assignee === "__unassigned__" ? lead.assigned_to : lead.assigned_to !== f.assignee)) return false;
  if (!oneOf(r.disp, lead.disposition) || !oneOf(r.disp2, cf.secondary_disposition || cf.sub_disposition)) return false;
  if (!oneOf(r.st, lead.status || "new")) return false;
  if (!r.fields.every((x) => x.keys.some((k) => has(lead[k] ?? cf[k], x.value)))) return false;
  if (!within(lead.created_at, r.created) || !within(lead.last_called_at, r.called) || !within(lead.follow_up_at, r.due)) return false;
  const fu = time(lead.follow_up_at);
  if (f.leadType === "fresh" && (fu || lead.last_called_at || (lead.status || "new") !== "new")) return false;
  if (f.leadType === "followup" && !fu && lead.status !== "follow_up") return false;
  if (f.leadType === "overdue" && !(fu && fu < Date.now())) return false;
  return true;
}

export function chipsFor(f, opts, campaigns, users) {
  const chips = [];
  const chip = (label, patch) => chips.push({ label, patch });
  const range = (t, a, b) => (f[a] || f[b]) && chip(`${t}: ${f[a] || "…"} to ${f[b] || "…"}`, { [a]: "", [b]: "" });
  if (f.search) chip(`Search: ${f.search}`, { search: "" });
  if (f.contact) chip(`Contact: ${f.contact}`, { contact: "" });
  if (f.campaignIds.length) chip(f.campaignIds.length > 1 ? `${f.campaignIds.length} campaigns` : `Campaign: ${campaigns.find((c) => String(c.id) === f.campaignIds[0])?.name || "selected"}`, { campaignIds: [] });
  if (f.leadType !== "all") chip({ fresh: "Fresh", followup: "Follow-up", fresh_followup: "Fresh + follow-up", overdue: "Overdue" }[f.leadType], { leadType: "all" });
  if (f.disposition !== "all") chip(opts.disp.get(f.disposition)?.label || "No disposition", { disposition: "all", secondary: "all" });
  if (f.secondary !== "all") chip(opts.disp.get(f.disposition)?.subs?.get(f.secondary)?.label || "No secondary", { secondary: "all" });
  if (f.status !== "all") chip(`Status: ${opts.status.get(f.status)?.label || f.status}`, { status: "all" });
  if (f.assignee !== "all") chip(`Handler: ${users.find((u) => u.id === f.assignee)?.full_name || "Unassigned"}`, { assignee: "all" });
  if (f.source) chip(`Lead Source: ${f.source}`, { source: "" });
  if (f.dueDate) chip(`Due: ${f.dueDate}`, { dueDate: "" });
  range("Created", "createdFrom", "createdTo");
  range("Called", "calledFrom", "calledTo");
  for (const [k, v] of Object.entries(f.fields)) {
    if (!v.trim()) continue;
    const rest = { ...f.fields };
    delete rest[k];
    chip(`${opts.fields.get(k)?.label || k}: ${v}`, { fields: rest });
  }
  if (f.uploadType !== "all") chip(`Upload: ${f.uploadType}`, { uploadType: "all" });
  return chips;
}
