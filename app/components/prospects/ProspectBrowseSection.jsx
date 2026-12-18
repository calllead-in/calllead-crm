"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { guardDownload } from "@/lib/downloadGuard";
import ProspectCallWorkspace from "./ProspectCallWorkspace";
import ProspectEditForm from "./ProspectEditForm";
import RecycleBinModal from "./RecycleBinModal";
import dynamic from "next/dynamic";

const ProspectFilterDrawer = dynamic(() => import("./ProspectFilterDrawer"));

const emptyFilters = {
  search: "",
  contact: "",
  source: "",
  project_id: "",
  assignee: "all",
  status: "all",
  disposition: "all",
  secondaryDisposition: "all",
  dueDate: "",
  createdFrom: "",
  createdTo: "",
  lastCalledFrom: "",
  lastCalledTo: "",
  onlyFreshCalls: false,
  onlyFollowUps: false,
  otherKey: "",
  otherValue: "",
};

const ALLOCATABLE_ROLES = new Set([
  "agent",
  "telecaller",
  "executive",
  "supervisor",
  "sv",
  "team_lead",
  "team_leader",
  "tl",
]);

// Who a user may transfer leads to (a calling user may always keep a lead for
// themself):
//   Tenant Admin / Super Admin -> Supervisor, Team Leader, Agent
//   Supervisor                 -> Team Leader, Agent (+ themself)
//   Team Leader                -> Agent (+ themself)
function canonicalTransferRole(role) {
  const r = String(role || "").trim().toLowerCase();
  if (r === "sv") return "supervisor";
  if (r === "team_lead" || r === "tl") return "team_leader";
  if (r === "telecaller" || r === "executive") return "agent";
  if (r === "admin") return "tenant_admin";
  return r;
}
const TRANSFER_TARGETS_BY_ROLE = {
  tenant_admin: ["supervisor", "team_leader", "agent"],
  super_admin: ["supervisor", "team_leader", "agent"],
  supervisor: ["team_leader", "agent"],
  team_leader: ["agent"],
  agent: [],
};
const CALLING_TRANSFER_ROLES = new Set(["supervisor", "team_leader", "agent"]);

const BASE_CSV_EXCLUDE_KEYS = new Set([
  "name",
  "phone",
  "email",
  "source",
  "status",
  "disposition",
  "secondary_disposition",
  "sub_disposition",
  "follow_up_at",
  "last_called_at",
  "amount",
  "remark",
  "serial_number",
]);

function getCustomFields(lead) {
  return lead?.custom_fields && typeof lead.custom_fields === "object"
    ? lead.custom_fields
    : {};
}

function getLeadFieldValue(lead, key) {
  if (!lead || !key) return "";
  if (key in lead && lead[key] !== undefined && lead[key] !== null) {
    return lead[key];
  }
  const cf = getCustomFields(lead);
  if (key in cf && cf[key] !== undefined && cf[key] !== null) {
    return cf[key];
  }
  return "";
}

function getSecondaryDisposition(lead) {
  const cf = getCustomFields(lead);
  return (
    lead?.secondary_disposition ||
    lead?.sub_disposition ||
    cf?.secondary_disposition ||
    cf?.sub_disposition ||
    ""
  );
}

function extractSecondaryOptions(dispObj) {
  const raw = Array.isArray(dispObj?.secondary_options)
    ? dispObj.secondary_options
    : Array.isArray(dispObj?.sub_dispositions)
    ? dispObj.sub_dispositions
    : typeof dispObj?.secondary_options === "string"
    ? dispObj.secondary_options.split(",")
    : typeof dispObj?.sub_dispositions === "string"
    ? dispObj.sub_dispositions.split(",")
    : [];
  return raw.map((s) => String(s || "").trim()).filter(Boolean);
}

function toLocalDateTimeInputValue(dateLike) {
  if (!dateLike) return "";
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function maskPhone(phone) {
  const raw = String(phone || "");
  if (!raw) return "—";
  const digits = raw.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

function formatFollowUpLabel(lead) {
  if (!lead?.follow_up_at) return "";
  const d = new Date(lead.follow_up_at);
  if (Number.isNaN(d.getTime())) return String(lead.follow_up_at);
  return d.toLocaleString();
}

function isTenantAdminRole(role) {
  return String(role || "").toLowerCase() === "tenant_admin";
}

function canRoleBeAllocatedLeads(role) {
  return ALLOCATABLE_ROLES.has(String(role || "").toLowerCase());
}

function getStatusBadgeStyle(status) {
  const s = String(status || "new").toLowerCase();
  if (s === "closed") {
    return {
      background: "#dcfce7",
      color: "#166534",
      border: "1px solid #86efac",
    };
  }
  if (s === "follow_up") {
    return {
      background: "#fef3c7",
      color: "#92400e",
      border: "1px solid #fcd34d",
    };
  }
  if (s === "contacted") {
    return {
      background: "#e0f2fe",
      color: "#075985",
      border: "1px solid #7dd3fc",
    };
  }
  return {
    background: "#f1f5f9",
    color: "#334155",
    border: "1px solid #cbd5e1",
  };
}

function toStartOfDayMs(dateStr) {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

function toEndOfDayMs(dateStr) {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T23:59:59.999`);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

function csvEscape(v) {
  const raw = v === null || v === undefined ? "" : String(v);
  // Prevent CSV formula injection in spreadsheet tools
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadFilteredCsv(rows, extraFields = []) {
  if (!guardDownload()) return;
  const baseHeaders = [
    "Name",
    "Phone",
    "Email",
    "Source",
    "Status",
    "Disposition",
    "Secondary Disposition",
    "Follow Up At",
    "Last Called At",
    "Amount",
    "Remark",
    "Serial Number",
  ];
  const extraKeys = [];
  const seenExtra = new Set();
  for (const f of extraFields || []) {
    const k = f?.field_key;
    if (k && !BASE_CSV_EXCLUDE_KEYS.has(k) && !seenExtra.has(k)) {
      seenExtra.add(k);
      extraKeys.push(k);
    }
  }
  const headers = [...baseHeaders, ...extraKeys];
  const lines = [headers.map(csvEscape).join(",")];

  for (const lead of rows || []) {
    const rowVals = [
      lead.name || "",
      lead.phone || "",
      lead.email || "",
      lead.source || "",
      lead.status || "new",
      lead.disposition || "",
      getSecondaryDisposition(lead),
      lead.follow_up_at || "",
      lead.last_called_at || "",
      getLeadFieldValue(lead, "amount"),
      getLeadFieldValue(lead, "remark") || lead.notes || "",
      getLeadFieldValue(lead, "serial_number"),
      ...extraKeys.map((k) => getLeadFieldValue(lead, k)),
    ];
    lines.push(rowVals.map(csvEscape).join(","));
  }

  const blob = new Blob([lines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `prospects-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const MAX_BULK_ALL = 100000;

export default function ProspectBrowseSection({
  session,
  profile,
  selectedTenantScope,
  leads = [],
  activeProjects = [],
  teamUsers = [],
  eligibleAssignees,
  dispositions = [],
  forms = [],
  callFields = [],
  onStartProspectCall,
  initialCallLead = null,
  onClearInitialCallLead,
  onDialLead,
  onPatchLeads,
  onDeleteLeads,
  onBulkAssign,
  onBulkUpdateDisposition,
  onBulkDelete,
  onDownloadCsv,
  onReload,
  onNotify,
}) {
  const normalizedRole = String(profile?.role || "").trim().toLowerCase();
  const isAgent = normalizedRole === "agent";
  const isSuperAdmin = normalizedRole === "super_admin";
  const canCall = !isTenantAdminRole(normalizedRole) && !isSuperAdmin; // Super Admin: no calling
  // Tenant Admin can transfer and unassign too (but cannot make calls and can
  // never receive leads - see allocationUsers).
  const canTransfer = !isAgent;

  const [draftFilters, setDraftFilters] = useState(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState(emptyFilters);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [serverRows, setServerRows] = useState([]);
  const [serverTotal, setServerTotal] = useState(0);
  const [serverFailed, setServerFailed] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [bulkProgress, setBulkProgress] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [recycleOpen, setRecycleOpen] = useState(false);
  const cancelBulkRef = useRef(false);

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState(
    canTransfer ? "assign" : "disposition"
  );
  const [bulkAssigneeId, setBulkAssigneeId] = useState("");
  const [bulkDisposition, setBulkDisposition] = useState("");
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  const [callingLeadId, setCallingLeadId] = useState(null);
  const [editingLead, setEditingLead] = useState(null);

  const [leadCampaignDispositions, setLeadCampaignDispositions] = useState([]);
  const [leadCampaignForms, setLeadCampaignForms] = useState([]);
  const [leadCampaignCallFields, setLeadCampaignCallFields] = useState([]);

  const [minAllowedFollowUpInput, setMinAllowedFollowUpInput] = useState(() =>
    toLocalDateTimeInputValue(Date.now())
  );

  const fetchedConfigProjectsRef = useRef(new Set());
  const inFlightConfigProjectsRef = useRef(new Set());

  useEffect(() => {
    const timer = setInterval(() => {
      setMinAllowedFollowUpInput(toLocalDateTimeInputValue(Date.now()));
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // Opened from a follow-up reminder / Follow-Ups "Call": jump straight into
  // the call workspace for that lead.
  useEffect(() => {
    if (!initialCallLead?.id || !canCall) return;
    setEditingLead(null);
    setCallingLeadId(initialCallLead.id);
    onClearInitialCallLead?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCallLead?.id, canCall]);

  useEffect(() => {
    if (!canTransfer && bulkAction === "assign") {
      setBulkAction("disposition");
    }
  }, [canTransfer, bulkAction]);

  const activeCallingLead = useMemo(() => {
    if (!callingLeadId) return null;
    return (leads || []).find((l) => l.id === callingLeadId) || null;
  }, [callingLeadId, leads]);

  const activeCallProjectId =
    activeCallingLead?.project_id || activeCallingLead?.campaign_id || "";

  useEffect(() => {
    if (!activeCallProjectId) {
      setLeadCampaignDispositions([]);
      setLeadCampaignForms([]);
      setLeadCampaignCallFields([]);
      return;
    }

    const projKey = String(activeCallProjectId);
    if (
      fetchedConfigProjectsRef.current.has(projKey) ||
      inFlightConfigProjectsRef.current.has(projKey)
    ) {
      return;
    }

    inFlightConfigProjectsRef.current.add(projKey);
    let cancelled = false;

    (async () => {
      try {
        const headers = session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : {};
        const params = new URLSearchParams({ project_id: projKey });
        if (isSuperAdmin && selectedTenantScope) {
          params.set("tenant_id", String(selectedTenantScope));
        }
        const res = await safeJsonFetch(
          `/api/call-config?${params.toString()}`,
          {
            method: "GET",
            headers,
            cache: "no-store",
          }
        );
        if (cancelled) return;
        if (res.ok) {
          const data = res.data || {};
          const dispList = Array.isArray(data?.dispositions)
            ? data.dispositions
            : Array.isArray(data?.data?.dispositions)
            ? data.data.dispositions
            : [];
          const formList = Array.isArray(data?.forms)
            ? data.forms
            : Array.isArray(data?.data?.forms)
            ? data.data.forms
            : [];
          const cfList = Array.isArray(data?.callFields)
            ? data.callFields
            : Array.isArray(data?.call_fields)
            ? data.call_fields
            : Array.isArray(data?.fields)
            ? data.fields
            : [];
          fetchedConfigProjectsRef.current.add(projKey);
          setLeadCampaignDispositions(dispList);
          setLeadCampaignForms(formList);
          setLeadCampaignCallFields(cfList);
        }
      } catch {
        if (!cancelled) {
          setLeadCampaignDispositions([]);
          setLeadCampaignForms([]);
          setLeadCampaignCallFields([]);
        }
      } finally {
        inFlightConfigProjectsRef.current.delete(projKey);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    activeCallProjectId,
    session?.access_token,
    isSuperAdmin,
    selectedTenantScope,
  ]);

  const effectiveDispositions = useMemo(() => {
    if (
      activeCallProjectId &&
      Array.isArray(leadCampaignDispositions) &&
      leadCampaignDispositions.length > 0
    ) {
      return leadCampaignDispositions;
    }
    return dispositions || [];
  }, [activeCallProjectId, leadCampaignDispositions, dispositions]);

  const effectiveForms = useMemo(() => {
    if (Array.isArray(forms) && forms.length > 0) return forms;
    return leadCampaignForms;
  }, [forms, leadCampaignForms]);

  const effectiveCallFields = useMemo(() => {
    if (Array.isArray(callFields) && callFields.length > 0) return callFields;
    return leadCampaignCallFields;
  }, [callFields, leadCampaignCallFields]);

  const campaignDispositions = useMemo(() => {
    const list = [];
    const seen = new Set();
    for (const d of effectiveDispositions || []) {
      const name =
        typeof d === "string"
          ? d.trim()
          : String(d?.name || d?.label || d?.disposition || "").trim();
      const pid = d?.project_id || d?.campaign_id || "";
      const dedupeKey = `${pid}:${name.toLowerCase()}`;
      if (name && !seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        list.push({
          ...(typeof d === "object" && d !== null ? d : {}),
          name,
          requires_followup: Boolean(d?.requires_followup),
          secondary_options: extractSecondaryOptions(d),
        });
      }
    }
    return list;
  }, [effectiveDispositions]);

  const allSecondaryDispositionChoices = useMemo(() => {
    const set = new Set();
    for (const d of campaignDispositions) {
      for (const opt of d.secondary_options || []) {
        set.add(opt);
      }
    }
    for (const l of leads || []) {
      const sec = getSecondaryDisposition(l);
      if (sec) set.add(String(sec).trim());
    }
    return Array.from(set);
  }, [campaignDispositions, leads]);

  const projectById = useMemo(() => {
    const map = {};
    for (const p of activeProjects || []) {
      map[p.id] = p;
    }
    return map;
  }, [activeProjects]);

  const userById = useMemo(() => {
    const map = {};
    for (const u of teamUsers || []) {
      map[u.id] = u;
    }
    return map;
  }, [teamUsers]);

  const allocationUsers = useMemo(() => {
    const sourceList = Array.isArray(eligibleAssignees)
      ? eligibleAssignees
      : teamUsers || [];
    const callerRole = canonicalTransferRole(normalizedRole);
    const targets = new Set(TRANSFER_TARGETS_BY_ROLE[callerRole] || []);
    const list = sourceList.filter((u) => {
      if (isTenantAdminRole(u?.role) || !canRoleBeAllocatedLeads(u?.role)) {
        return false;
      }
      if (profile?.id && String(u?.id) === String(profile.id)) {
        return CALLING_TRANSFER_ROLES.has(callerRole);
      }
      return targets.has(canonicalTransferRole(u?.role));
    });
    // Supervisors and Team Leaders can always transfer to their own name.
    if (
      profile?.id &&
      CALLING_TRANSFER_ROLES.has(callerRole) &&
      callerRole !== "agent" &&
      !list.some((u) => String(u?.id) === String(profile.id))
    ) {
      list.unshift({
        id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
        user_id: profile.user_id,
        role: profile.role,
      });
    }
    return list;
  }, [eligibleAssignees, teamUsers, normalizedRole, profile]);

  const otherFieldOptions = useMemo(() => {
    const base = [
      { key: "serial_number", label: "Serial Number (serial_number)" },
      { key: "amount", label: "Amount (amount)" },
      { key: "remark", label: "Remark (remark)" },
      { key: "city", label: "City (city)" },
    ];
    const seen = new Set(base.map((b) => b.key));
    for (const cf of effectiveCallFields || []) {
      if (cf?.field_key && !seen.has(cf.field_key)) {
        seen.add(cf.field_key);
        base.push({
          key: cf.field_key,
          label: `${cf.label || cf.field_key} (${cf.field_key})`,
        });
      }
    }
    return base;
  }, [effectiveCallFields]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (appliedFilters.search.trim()) count += 1;
    if (appliedFilters.contact.trim()) count += 1;
    if (appliedFilters.source.trim()) count += 1;
    if (appliedFilters.project_id) count += 1;
    if (appliedFilters.assignee !== "all") count += 1;
    if (appliedFilters.status !== "all") count += 1;
    if (appliedFilters.disposition !== "all") count += 1;
    if (appliedFilters.secondaryDisposition !== "all") count += 1;
    if (appliedFilters.dueDate) count += 1;
    if (appliedFilters.createdFrom || appliedFilters.createdTo) count += 1;
    if (appliedFilters.lastCalledFrom || appliedFilters.lastCalledTo) count += 1;
    if (appliedFilters.onlyFreshCalls) count += 1;
    if (appliedFilters.onlyFollowUps) count += 1;
    if (appliedFilters.otherKey && appliedFilters.otherValue.trim()) count += 1;
    return count;
  }, [appliedFilters]);

  const clientFilteredLeads = useMemo(() => {
    const searchNeedle = appliedFilters.search.trim().toLowerCase();
    const contactNeedle = appliedFilters.contact.trim().toLowerCase();
    const sourceNeedle = appliedFilters.source.trim().toLowerCase();
    const otherNeedle =
      appliedFilters.otherKey && appliedFilters.otherValue.trim()
        ? appliedFilters.otherValue.trim().toLowerCase()
        : "";
    const createdStart = toStartOfDayMs(appliedFilters.createdFrom);
    const createdEnd = toEndOfDayMs(appliedFilters.createdTo);
    const calledStart = toStartOfDayMs(appliedFilters.lastCalledFrom);
    const calledEnd = toEndOfDayMs(appliedFilters.lastCalledTo);
    const dueDateFilter = appliedFilters.dueDate || "";

    return (leads || []).filter((lead) => {
      if (!lead || lead.is_deleted) return false;
      if (isAgent && profile?.id && lead.assigned_to !== profile.id) {
        return false;
      }
      if (
        appliedFilters.project_id &&
        lead.project_id !== appliedFilters.project_id
      ) {
        return false;
      }
      if (searchNeedle) {
        const nameMatch = String(lead.name || "")
          .toLowerCase()
          .includes(searchNeedle);
        const phoneMatch = String(lead.phone || "")
          .toLowerCase()
          .includes(searchNeedle);
        const emailMatch = String(lead.email || "")
          .toLowerCase()
          .includes(searchNeedle);
        const serialMatch = String(getLeadFieldValue(lead, "serial_number"))
          .toLowerCase()
          .includes(searchNeedle);
        if (!nameMatch && !phoneMatch && !emailMatch && !serialMatch) return false;
      }
      if (contactNeedle) {
        const hit =
          String(lead.phone || "").toLowerCase().includes(contactNeedle) ||
          String(lead.email || "").toLowerCase().includes(contactNeedle);
        if (!hit) return false;
      }
      if (sourceNeedle) {
        if (!String(lead.source || "").toLowerCase().includes(sourceNeedle))
          return false;
      }
      if (appliedFilters.assignee !== "all") {
        if (appliedFilters.assignee === "__unassigned__" && lead.assigned_to) {
          return false;
        }
        if (
          appliedFilters.assignee !== "__unassigned__" &&
          lead.assigned_to !== appliedFilters.assignee
        ) {
          return false;
        }
      }
      const st = String(lead.status || "new").toLowerCase();
      if (
        appliedFilters.status !== "all" &&
        (lead.status || "new") !== appliedFilters.status
      ) {
        return false;
      }
      if (appliedFilters.disposition !== "all") {
        if (appliedFilters.disposition === "__none__" && lead.disposition) {
          return false;
        }
        if (
          appliedFilters.disposition !== "__none__" &&
          (lead.disposition || "") !== appliedFilters.disposition
        ) {
          return false;
        }
      }
      const secDispVal = String(getSecondaryDisposition(lead) || "");
      if (appliedFilters.secondaryDisposition !== "all") {
        if (appliedFilters.secondaryDisposition === "__none__" && secDispVal) {
          return false;
        }
        if (
          appliedFilters.secondaryDisposition !== "__none__" &&
          secDispVal !== appliedFilters.secondaryDisposition
        ) {
          return false;
        }
      }
      if (dueDateFilter) {
        if (!lead.follow_up_at) return false;
        const fuDate = new Date(lead.follow_up_at).toISOString().slice(0, 10);
        if (fuDate !== dueDateFilter) return false;
      }
      if (createdStart !== null || createdEnd !== null) {
        const cMs = lead.created_at ? new Date(lead.created_at).getTime() : NaN;
        if (Number.isNaN(cMs)) return false;
        if (createdStart !== null && cMs < createdStart) return false;
        if (createdEnd !== null && cMs > createdEnd) return false;
      }
      if (calledStart !== null || calledEnd !== null) {
        const lcMs = lead.last_called_at
          ? new Date(lead.last_called_at).getTime()
          : NaN;
        if (Number.isNaN(lcMs)) return false;
        if (calledStart !== null && lcMs < calledStart) return false;
        if (calledEnd !== null && lcMs > calledEnd) return false;
      }
      const hasFollowUp = Boolean(lead.follow_up_at);
      const wasCalled = Boolean(lead.last_called_at) || st !== "new";
      if (appliedFilters.onlyFreshCalls && (hasFollowUp || wasCalled)) return false;
      if (appliedFilters.onlyFollowUps && !hasFollowUp && st !== "follow_up") {
        return false;
      }
      if (otherNeedle) {
        const val = getLeadFieldValue(lead, appliedFilters.otherKey);
        if (!String(val).toLowerCase().includes(otherNeedle)) return false;
      }
      return true;
    });
  }, [leads, appliedFilters, isAgent, profile?.id]);

  // Rows come from the server one page at a time (fast even with lakhs of prospects).
  // If that call ever fails we fall back to the old in-browser filtering.
  const usingServer = !serverFailed;
  const effectiveLimit = Number(pageSize) || 10;
  const totalCount = usingServer ? serverTotal : clientFilteredLeads.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / effectiveLimit));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const visibleLeads = useMemo(() => {
    if (usingServer) return serverRows;
    const start = (currentPage - 1) * effectiveLimit;
    return clientFilteredLeads.slice(start, start + effectiveLimit);
  }, [usingServer, serverRows, clientFilteredLeads, currentPage, effectiveLimit]);
  const filteredLeads = usingServer ? serverRows : clientFilteredLeads;

  function buildServerParams() {
    const f = appliedFilters;
    const p = new URLSearchParams();
    p.set("paged", "1");
    if (isSuperAdmin && selectedTenantScope) p.set("tenant_id", String(selectedTenantScope));
    const projs = (activeProjects || []).map((x) => x?.id).filter(Boolean);
    if (f.project_id) p.set("project_id", String(f.project_id));
    else if (projs.length === 1) p.set("project_id", String(projs[0]));
    else if (projs.length > 1) p.set("project_ids", projs.slice(0, 200).join(","));
    if (f.search.trim()) p.set("q", f.search.trim());
    if (f.contact.trim()) p.set("contact", f.contact.trim());
    if (f.source.trim()) p.set("source", f.source.trim());
    if (f.assignee !== "all") p.set("assignee", f.assignee);
    if (f.status !== "all") p.set("st", f.status);
    if (f.disposition !== "all") p.set("disp", f.disposition);
    if (f.secondaryDisposition !== "all") p.set("disp2", f.secondaryDisposition);
    if (f.dueDate) p.set("due", f.dueDate);
    const cs = toStartOfDayMs(f.createdFrom), ce = toEndOfDayMs(f.createdTo);
    const ls = toStartOfDayMs(f.lastCalledFrom), le = toEndOfDayMs(f.lastCalledTo);
    if (cs !== null) p.set("created_from", new Date(cs).toISOString());
    if (ce !== null) p.set("created_to", new Date(ce).toISOString());
    if (ls !== null) p.set("called_from", new Date(ls).toISOString());
    if (le !== null) p.set("called_to", new Date(le).toISOString());
    if (f.onlyFreshCalls) p.set("fresh", "1");
    if (f.onlyFollowUps) p.set("fu", "1");
    if (f.otherKey && f.otherValue.trim()) {
      p.set("ok", f.otherKey);
      p.set("ov", f.otherValue.trim());
    }
    return p;
  }
  const serverParamsKey = buildServerParams().toString();

  useEffect(() => {
    if (!session?.access_token) return undefined;
    let off = false;
    const p = new URLSearchParams(serverParamsKey);
    p.set("page", String(currentPage));
    p.set("page_size", String(effectiveLimit));
    safeJsonFetch(`/api/leads?${p.toString()}`, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then((res) => {
        if (off) return;
        if (res.ok && Array.isArray(res.data?.leads)) {
          setServerRows(res.data.leads);
          setServerTotal(Number(res.data.total) || 0);
          setServerFailed(false);
        } else {
          setServerFailed(true);
        }
      })
      .catch(() => {
        if (!off) setServerFailed(true);
      });
    return () => {
      off = true;
    };
  }, [serverParamsKey, currentPage, effectiveLimit, session?.access_token, leads, refreshTick]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleIdSet = useMemo(
    () => new Set(visibleLeads.map((l) => l.id)),
    [visibleLeads]
  );
  const allVisibleSelected =
    visibleLeads.length > 0 &&
    (selectAllMatching || visibleLeads.every((l) => selectedIdSet.has(l.id)));

  const selectionCount = selectAllMatching ? totalCount : selectedIds.length;
  const hasSelection = selectionCount > 0;
  const isDeleteBulk = bulkAction === "delete";

  const handleOpenCallWorkspace = useCallback(
    (lead) => {
      if (!lead || !canCall) return;
      setEditingLead(null);
      setCallingLeadId(lead.id);
      if (typeof onStartProspectCall === "function") {
        onStartProspectCall(lead);
      }
    },
    [canCall, onStartProspectCall]
  );

  function handleApplyFilters(e) {
    e?.preventDefault?.();
    setAppliedFilters({ ...draftFilters });
    setCurrentPage(1);
    setSelectedIds([]);
    setSelectAllMatching(false);
    onNotify?.("Applied prospect filters.");
  }

  function handleClearFilters() {
    setDraftFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setCurrentPage(1);
    setSelectedIds([]);
    setSelectAllMatching(false);
    onNotify?.("Cleared prospect filters.");
  }

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectAllMatching(false);
      setSelectedIds((prev) => prev.filter((id) => !visibleIdSet.has(id)));
    } else {
      setSelectedIds((prev) =>
        Array.from(new Set([...prev, ...visibleLeads.map((l) => l.id)]))
      );
    }
  }

  function toggleSelectRow(id) {
    if (selectAllMatching) {
      // Switch from "all matching" to the ticked rows of this page minus the one just unticked.
      setSelectAllMatching(false);
      setSelectedIds(visibleLeads.map((l) => l.id).filter((x) => x !== id));
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function runBulkPatchApi(ids, patchBody) {
    if (!session?.access_token) {
      return { ok: false, error: "Missing session token." };
    }
    return safeJsonFetch("/api/leads", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        lead_ids: ids,
        ...patchBody,
        ...(isSuperAdmin && selectedTenantScope
          ? { tenant_id: selectedTenantScope }
          : {}),
      }),
    });
  }

  async function runBulkDeleteApi(idsToDelete) {
    if (!session?.access_token) {
      return { ok: false, error: "Missing session token." };
    }
    return safeJsonFetch("/api/leads", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        lead_ids: idsToDelete,
        ...(isSuperAdmin && selectedTenantScope
          ? { tenant_id: selectedTenantScope }
          : {}),
      }),
    });
  }

  // Sends ids to the server 500 at a time, with progress and a Cancel button.
  async function runBatches(ids, label, sendChunk) {
    cancelBulkRef.current = false;
    let done = 0;
    for (let i = 0; i < ids.length; i += 500) {
      if (cancelBulkRef.current) return { ok: false, done, cancelled: true };
      const chunk = ids.slice(i, i + 500);
      const res = await sendChunk(chunk);
      if (!res.ok) {
        return { ok: false, done, error: res.data?.error || res.error || "Request failed." };
      }
      done += chunk.length;
      setBulkProgress(`${label} ${done} / ${ids.length}`);
    }
    return { ok: true, done };
  }

  // "Select all N matching": fetch just the ids for the current filter (1000 per call).
  async function collectMatchingIds() {
    const base = buildServerParams();
    base.set("ids_only", "1");
    const fetchPage = async (offset) => {
      const p = new URLSearchParams(base);
      p.set("offset", String(offset));
      p.set("limit", "1000");
      const res = await safeJsonFetch(`/api/leads?${p.toString()}`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) throw new Error(res.data?.error || "Could not load matching prospects.");
      return res.data;
    };
    const first = await fetchPage(0);
    const ids = [...(first.ids || [])];
    const total = Number(first.total) || ids.length;
    const offsets = [];
    for (let o = 1000; o < total; o += 1000) offsets.push(o);
    for (let i = 0; i < offsets.length; i += 4) {
      if (cancelBulkRef.current) break;
      const parts = await Promise.all(offsets.slice(i, i + 4).map(fetchPage));
      parts.forEach((r) => ids.push(...(r.ids || [])));
      setBulkProgress(`Collecting ${Math.min(ids.length, total)} / ${total}`);
    }
    return Array.from(new Set(ids));
  }

  async function handleExecuteBulkAction(e) {
    e.preventDefault();
    if (bulkSubmitting) return;
    if (!hasSelection) {
      onNotify?.("Select at least one prospect checkbox first.");
      return;
    }
    if (selectAllMatching && totalCount > MAX_BULK_ALL) {
      onNotify?.(`Too many matching prospects (${totalCount}). Narrow the filter to ${MAX_BULK_ALL} or fewer.`);
      return;
    }

    if (bulkAction === "assign") {
      if (!canTransfer) {
        onNotify?.("You are not authorized to transfer or assign leads.");
        return;
      }
      const chosenUser = bulkAssigneeId ? userById[bulkAssigneeId] : null;
      if (chosenUser && !canRoleBeAllocatedLeads(chosenUser.role)) {
        onNotify?.("Leads cannot be allocated to Tenant Admin.");
        return;
      }
      if (
        bulkAssigneeId &&
        !allocationUsers.some((u) => String(u.id) === String(bulkAssigneeId))
      ) {
        onNotify?.("You are not allowed to transfer leads to this user.");
        return;
      }
    }
    if (bulkAction === "disposition" && !bulkDisposition) {
      onNotify?.("Choose a disposition before applying.");
      return;
    }
    if (bulkAction === "delete") {
      if (selectAllMatching) {
        if (deleteConfirmText.trim() !== String(totalCount)) {
          onNotify?.(`To delete all ${totalCount} matching prospects, type ${totalCount} in the confirm box.`);
          return;
        }
      } else if (
        typeof window !== "undefined" &&
        !window.confirm(`Delete ${selectedIds.length} selected prospect(s)? They move to the Recycle Bin and an admin can restore them.`)
      ) {
        return;
      }
    }

    setBulkSubmitting(true);
    try {
      const ids = selectAllMatching ? await collectMatchingIds() : selectedIds;
      if (ids.length === 0) {
        onNotify?.("No prospects matched.");
        return;
      }
      const viaParent = !selectAllMatching && ids.length <= 500;

      if (bulkAction === "assign") {
        const patch = { assigned_to: bulkAssigneeId || null };
        if (viaParent && onBulkAssign) {
          await onBulkAssign(ids, patch.assigned_to);
        } else {
          const r = await runBatches(ids, "Assigning", (c) => runBulkPatchApi(c, patch));
          if (!r.ok) {
            onNotify?.(r.cancelled ? `Stopped after ${r.done} prospect(s).` : r.error || "Failed to assign selected prospects.");
            return;
          }
          if (viaParent) onPatchLeads?.(ids, patch);
        }
        onNotify?.(`Updated assignment for ${ids.length} prospect(s).`);
      } else if (bulkAction === "disposition") {
        const bulkDispObj = (campaignDispositions || []).find(
          (d) =>
            String(d?.name || "").toLowerCase() ===
            String(bulkDisposition).trim().toLowerCase()
        );
        const nextStatus =
          String(bulkDispObj?.linked_status || "").trim() ||
          (String(bulkDisposition).trim().toLowerCase() === "close" ? "closed" : "contacted");
        const patch = { disposition: bulkDisposition, status: nextStatus };
        if (viaParent && onBulkUpdateDisposition) {
          await onBulkUpdateDisposition(ids, bulkDisposition);
        } else {
          const r = await runBatches(ids, "Updating", (c) => runBulkPatchApi(c, patch));
          if (!r.ok) {
            onNotify?.(r.cancelled ? `Stopped after ${r.done} prospect(s).` : r.error || "Failed to update disposition.");
            return;
          }
          if (viaParent) onPatchLeads?.(ids, patch);
        }
        onNotify?.(`Updated disposition to "${bulkDisposition}" for ${ids.length} prospect(s).`);
      } else if (bulkAction === "delete") {
        if (viaParent && onBulkDelete) {
          await onBulkDelete(ids);
        } else {
          const r = await runBatches(ids, "Deleting", (c) => runBulkDeleteApi(c));
          if (!r.ok) {
            onNotify?.(r.cancelled ? `Stopped after ${r.done} prospect(s).` : r.error || "Failed to delete selected prospects.");
            return;
          }
          if (viaParent) onDeleteLeads?.(ids);
        }
        onNotify?.(`Deleted ${ids.length} prospect(s). An admin can restore them from the Recycle Bin.`);
      }

      setSelectedIds([]);
      setSelectAllMatching(false);
      setDeleteConfirmText("");
      await onReload?.();
    } catch (err) {
      onNotify?.(err?.message || "Bulk action failed.");
    } finally {
      setBulkProgress("");
      setBulkSubmitting(false);
      setRefreshTick((t) => t + 1);
    }
  }

  async function handleExportCsvClick() {
    if (onDownloadCsv) {
      onDownloadCsv(filteredLeads);
      return;
    }
    if (!usingServer) {
      downloadFilteredCsv(clientFilteredLeads, effectiveCallFields);
      onNotify?.(`Downloaded CSV for ${clientFilteredLeads.length} prospect(s).`);
      return;
    }
    const cap = 20000;
    const rows = [];
    const base = buildServerParams();
    base.set("export", "1");
    base.set("page_size", "1000");
    for (let page = 1; rows.length < Math.min(totalCount, cap); page += 1) {
      const p = new URLSearchParams(base);
      p.set("page", String(page));
      const res = await safeJsonFetch(`/api/leads?${p.toString()}`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok || !Array.isArray(res.data?.leads) || res.data.leads.length === 0) break;
      rows.push(...res.data.leads);
    }
    downloadFilteredCsv(rows, effectiveCallFields);
    onNotify?.(
      totalCount > cap
        ? `Downloaded the first ${rows.length} of ${totalCount} prospects. Use a narrower filter for the rest.`
        : `Downloaded CSV for ${rows.length} prospect(s).`
    );
  }

  if (activeCallingLead && canCall) {
    const campaignObj =
      projectById[activeCallingLead.project_id || activeCallingLead.campaign_id] ||
      null;
    const activeCallingHidePhone = Boolean(campaignObj?.hide_phone_numbers);
    return (
      <ProspectCallWorkspace
        session={session}
        profile={profile}
        selectedTenantScope={selectedTenantScope}
        lead={activeCallingLead}
        campaign={campaignObj}
        hidePhoneNumbers={activeCallingHidePhone}
        dispositions={campaignDispositions}
        forms={effectiveForms}
        callFields={effectiveCallFields}
        onClose={() => setCallingLeadId(null)}
        onDialLead={onDialLead}
        onPatchLeads={onPatchLeads}
        onReload={onReload}
        onNotify={onNotify}
      />
    );
  }

  if (editingLead) {
    const editingHidePhone = Boolean(
      projectById[editingLead.project_id || editingLead.campaign_id]
        ?.hide_phone_numbers
    );
    return (
      <ProspectEditForm
        session={session}
        profile={profile}
        selectedTenantScope={selectedTenantScope}
        lead={editingLead}
        hidePhoneNumbers={editingHidePhone}
        callFields={effectiveCallFields}
        campaignDispositions={campaignDispositions}
        allSecondaryDispositionChoices={allSecondaryDispositionChoices}
        minAllowedFollowUpInput={minAllowedFollowUpInput}
        onClose={() => setEditingLead(null)}
        onPatchLeads={onPatchLeads}
        onReload={onReload}
        onNotify={onNotify}
      />
    );
  }

  const emptyCell = (v) => (v === "" || v === null || v === undefined ? " pb-td-empty" : "");

  return (
    <section className="pb-wrap">
      <div className="pb-head">
        <div className="pb-title-row">
          <h3 className="pb-title">Prospects Browse</h3>
          <span className="pb-count">{totalCount} matching</span>
        </div>

        <div className="pb-tools">
          <button
            type="button"
            className="cp-btn"
            aria-pressed={filterDrawerOpen}
            onClick={() => setFilterDrawerOpen((prev) => !prev)}
          >
            {filterDrawerOpen ? "Hide Filters" : "Filter"}
            {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </button>
          <button type="button" className="cp-btn" onClick={() => onReload?.()}>
            Refresh
          </button>
          <button type="button" className="cp-btn" onClick={handleExportCsvClick}>
            Download Leads + Calling CSV
          </button>
          {(isSuperAdmin || isTenantAdminRole(normalizedRole)) && (
            <button type="button" className="cp-btn" onClick={() => setRecycleOpen(true)}>
              Recycle Bin
            </button>
          )}
        </div>
      </div>

      {recycleOpen && (
        <RecycleBinModal
          token={session?.access_token}
          tenantId={isSuperAdmin ? selectedTenantScope : ""}
          onClose={() => setRecycleOpen(false)}
          onRestored={() => onReload?.()}
        />
      )}

      {filterDrawerOpen && (
        <ProspectFilterDrawer
          draftFilters={draftFilters}
          setDraftFilters={setDraftFilters}
          isAgent={isAgent}
          allocationUsers={allocationUsers}
          activeProjects={activeProjects}
          campaignDispositions={campaignDispositions}
          allSecondaryDispositionChoices={allSecondaryDispositionChoices}
          otherFieldOptions={otherFieldOptions}
          onApply={handleApplyFilters}
          onClear={handleClearFilters}
        />
      )}

      <div className="pb-bar">
        <div>
          Displaying <strong>{visibleLeads.length}</strong> of <strong>{totalCount}</strong>{" "}
          prospect(s)
          {!isAgent && hasSelection && <span className="pb-sel">· {selectionCount} selected</span>}
        </div>

        <div className="pb-view">
          <select
            className="cp-select"
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
          >
            <option value={10}>10 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
            <option value={100}>100 / page</option>
          </select>
        </div>
      </div>

      {!isAgent && allVisibleSelected && totalCount > visibleLeads.length && (
        <div className="ss-hint" style={{ margin: "6px 0", padding: "8px 12px", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8 }}>
          {selectAllMatching ? (
            <>
              All <strong>{totalCount}</strong> prospects matching this filter are selected.{" "}
              <button type="button" className="cp-btn ss-btn-sm" onClick={() => { setSelectAllMatching(false); setSelectedIds([]); }}>
                Clear selection
              </button>
            </>
          ) : (
            <>
              All {visibleLeads.length} prospects on this page are selected.{" "}
              <button type="button" className="cp-btn ss-btn-sm" onClick={() => setSelectAllMatching(true)}>
                Select all {totalCount} matching this filter
              </button>
            </>
          )}
        </div>
      )}

      <div className="pb-tablewrap">
        <table className="pb-table">
          <thead>
            <tr>
              {!isAgent && (
                <th className="pb-center" style={{ width: 38 }}>
                  <input
                    type="checkbox"
                    aria-label="Select all visible prospects"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                  />
                </th>
              )}
              <th>Customer</th>
              <th>Phone</th>
              <th>Amount</th>
              <th>Remark</th>
              <th>Serial</th>
              <th>Assigned To</th>
              <th>Status</th>
              <th>Disposition</th>
              <th className="pb-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleLeads.map((lead) => {
              const rowCampaign = projectById[lead.project_id || lead.campaign_id] || null;
              const hidePhone = Boolean(rowCampaign?.hide_phone_numbers);
              const assignee = userById[lead.assigned_to];
              const amountVal = getLeadFieldValue(lead, "amount");
              const remarkVal = getLeadFieldValue(lead, "remark") || lead.notes;
              const serialVal = getLeadFieldValue(lead, "serial_number");
              const secDispVal = getSecondaryDisposition(lead);
              const isSelected = selectAllMatching || selectedIdSet.has(lead.id);
              const badgeStyle = getStatusBadgeStyle(lead.status);
              const followUpLabel = formatFollowUpLabel(lead);

              return (
                <tr key={lead.id} aria-selected={isAgent ? undefined : isSelected}>
                  {!isAgent && (
                    <td className="pb-center" data-label="Select">
                      <input
                        type="checkbox"
                        aria-label={`Select ${lead.name || lead.phone}`}
                        checked={isSelected}
                        onChange={() => toggleSelectRow(lead.id)}
                      />
                    </td>
                  )}
                  <td className="pb-td-name" data-label="Customer">
                    <strong className="pb-strong">{lead.name || "—"}</strong>
                    {lead.email && <div className="pb-sub">{lead.email}</div>}
                    {followUpLabel && <div className="pb-sub pb-sub--fu">Follow-up: {followUpLabel}</div>}
                  </td>
                  <td data-label="Phone">
                    <strong className="pb-strong">
                      {hidePhone ? maskPhone(lead.phone) : lead.phone || "—"}
                    </strong>
                  </td>
                  <td className={emptyCell(amountVal).trim()} data-label="Amount">
                    {amountVal !== "" ? String(amountVal) : "—"}
                  </td>
                  <td className={emptyCell(remarkVal).trim()} data-label="Remark">
                    {remarkVal ? String(remarkVal) : "—"}
                  </td>
                  <td className={emptyCell(serialVal).trim()} data-label="Serial">
                    {serialVal ? <code>{String(serialVal)}</code> : "—"}
                  </td>
                  <td data-label="Assigned">
                    {assignee ? (
                      <span>
                        {assignee.full_name || assignee.email}
                        {assignee.user_id ? ` (${assignee.user_id})` : ""}
                      </span>
                    ) : (
                      <span className="pc-muted">Unassigned</span>
                    )}
                  </td>
                  <td data-label="Status">
                    <span className="pb-badge" style={badgeStyle}>
                      {lead.status || "new"}
                    </span>
                  </td>
                  <td data-label="Disposition">
                    <div>
                      <div>{lead.disposition || "—"}</div>
                      {secDispVal && <div className="pb-sub">{secDispVal}</div>}
                    </div>
                  </td>
                  <td className="pb-td-act pb-center">
                    <div className="pb-acts">
                      <button
                        type="button"
                        className="cp-btn ss-btn-sm"
                        onClick={() => {
                          setCallingLeadId(null);
                          setEditingLead(lead);
                        }}
                      >
                        Edit
                      </button>
                      {canCall && (
                        <button
                          type="button"
                          className="cp-btn dl-call ss-btn-sm"
                          onClick={() => handleOpenCallWorkspace(lead)}
                        >
                          Call
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {visibleLeads.length === 0 && (
              <tr className="pb-tr-note">
                <td colSpan={isAgent ? "9" : "10"} className="pb-empty">
                  {isAgent
                    ? "No prospects are currently allocated to you in this campaign."
                    : "No prospects match the active filters."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="pb-pager">
          <button
            type="button"
            className="cp-btn"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          >
            ← Prev
          </button>
          <span>
            Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong>
          </span>
          <button
            type="button"
            className="cp-btn"
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          >
            Next →
          </button>
        </div>
      )}

      {!isAgent && (
        <form
          className={`pb-bulk${hasSelection ? (isDeleteBulk ? " pb-bulk--del" : " pb-bulk--on") : ""}`}
          onSubmit={handleExecuteBulkAction}
        >
          <div className="pb-bulk-fields">
            <span className="pb-bulk-count">Selected: {selectionCount}</span>

            <select
              className="cp-select"
              aria-label="Bulk action"
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              disabled={bulkSubmitting}
            >
              {canTransfer && <option value="assign">Transfer / Assign Handler</option>}
              <option value="disposition">Update Disposition</option>
              <option value="delete">Delete Selected (Recycle Bin)</option>
            </select>

            {bulkAction === "assign" && canTransfer && (
              <select
                className="cp-select"
                aria-label="Handler"
                value={bulkAssigneeId}
                onChange={(e) => setBulkAssigneeId(e.target.value)}
                disabled={bulkSubmitting}
              >
                <option value="">-- Unassign --</option>
                {allocationUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name || u.email} {u.user_id ? `(${u.user_id})` : ""}
                  </option>
                ))}
              </select>
            )}

            {bulkAction === "disposition" && (
              <select
                className="cp-select"
                aria-label="Disposition"
                value={bulkDisposition}
                onChange={(e) => setBulkDisposition(e.target.value)}
                disabled={bulkSubmitting}
              >
                <option value="">-- Select Disposition --</option>
                {campaignDispositions.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}

            {bulkAction === "delete" && selectAllMatching && (
              <input
                className="cp-select"
                aria-label="Type the number to confirm"
                placeholder={`Type ${totalCount} to confirm`}
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                disabled={bulkSubmitting}
              />
            )}

            {bulkSubmitting && bulkProgress && <span className="pb-sel">{bulkProgress}</span>}
            {bulkSubmitting && (
              <button type="button" className="cp-btn ss-btn-sm" onClick={() => { cancelBulkRef.current = true; }}>
                Cancel
              </button>
            )}

            {hasSelection && (
              <button
                type="button"
                className="cp-btn ss-btn-sm"
                disabled={bulkSubmitting}
                onClick={() => { setSelectedIds([]); setSelectAllMatching(false); }}
              >
                Clear Selection
              </button>
            )}

            {bulkAction === "assign" && canTransfer && allocationUsers.length === 0 && (
              <span className="pb-bulk-warn">
                Add users in the <strong>Members</strong> tab first to allocate leads.
              </span>
            )}
          </div>

          {!hasSelection && <div className="ss-hint">Tick one or more prospects above to enable bulk actions.</div>}

          <button type="submit" className="cp-btn pb-bulk-go" disabled={bulkSubmitting || !hasSelection}>
            {bulkSubmitting ? "Working..." : isDeleteBulk ? "Delete" : "Apply"}
          </button>
        </form>
      )}
    </section>
  );
}
