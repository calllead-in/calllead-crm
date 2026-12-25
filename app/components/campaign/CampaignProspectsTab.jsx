"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseCsvRows, safeJsonFetch } from "@/lib/crmHelpers";
import { configuredAppUrl } from "@/lib/appUrl";
import {
  buildLeadCsvSample,
  getTenantSampleUserIds,
} from "@/lib/leadSampleHelpers";
import { getLeadSource } from "@/lib/leadOrigin";
import { confirmDialog } from "@/lib/confirmDialog";

function toKey(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function escapeCsvCell(val) {
  const str = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getDigits(val) {
  return String(val || "").replace(/\D/g, "");
}

function buildDefaultTwoLeadPayload(teamUsers = []) {
  const { firstUserId, secondUserId } = getTenantSampleUserIds(teamUsers);
  return JSON.stringify(
    {
      leads: [
        {
          name: "Rahul Sharma",
          phone: "9876543210",
          email: "rahul@example.com",
          serial_number: "SN-1001",
          lead_source: "Website",
          user_id: firstUserId,
        },
        {
          name: "Priya Nair",
          phone: "9876543211",
          email: "priya@example.com",
          serial_number: "SN-1002",
          lead_source: "Referral",
          user_id: secondUserId,
        },
      ],
    },
    null,
    2
  );
}

function extractComparableRecord(rowObj, uniqueKey) {
  const cf =
    rowObj.custom_fields && typeof rowObj.custom_fields === "object"
      ? rowObj.custom_fields
      : {};
  const payload = {
    name: String(rowObj.name || "").trim(),
    phone: getDigits(rowObj.phone) || String(rowObj.phone || "").trim(),
    email: String(rowObj.email || "").trim().toLowerCase(),
    notes: String(rowObj.notes || "").trim(),
    user_id: String(rowObj.user_id || "").trim(),
    custom_fields: cf,
  };
  const uniqueVal =
    uniqueKey === "phone"
      ? getDigits(rowObj.phone)
      : uniqueKey === "email"
      ? String(rowObj.email || "").trim().toLowerCase()
      : uniqueKey === "name"
      ? String(rowObj.name || "").trim().toLowerCase()
      : String(rowObj[uniqueKey] ?? cf[uniqueKey] ?? "")
          .trim()
          .toLowerCase();

  return {
    uniqueVal,
    signature: JSON.stringify(payload),
    payload,
  };
}

const UPLOAD_CHUNK_SIZE = 200; // rows per request, keeps each call well under server time limits
const STALE_PROCESSING_MS = 5 * 60 * 1000; // "Processing" with no finish after 30 min = interrupted (Stop button also ends it manually)

function normalizeDbLog(row) {
  const status = row.status || "Imported";
  const createdAt = row.created_at || row.createdAt || new Date().toISOString();
  const lastTouch = row.updated_at || row.summary?.last_progress_at || createdAt;
  const isStale =
    status === "Processing" &&
    Date.now() - new Date(lastTouch).getTime() > STALE_PROCESSING_MS;
  return {
    isStale,
    id: row.id,
    fileName: row.file_name || row.fileName || "upload.csv",
    uploadedByName: row.uploaded_by_name || row.uploadedByName || "Unknown",
    uploadedByRole: row.uploaded_by_role || row.uploadedByRole || "staff",
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    status: row.status || "Imported",
    uniqueKey: row.unique_key || row.uniqueKey || "phone",
    headers: Array.isArray(row.headers) ? row.headers : [],
    rawRows: Array.isArray(row.raw_rows) ? row.raw_rows : row.rawRows || [],
    columnMapping:
      row.column_mapping && typeof row.column_mapping === "object"
        ? row.column_mapping
        : row.columnMapping || {},
    summary:
      row.summary && typeof row.summary === "object"
        ? row.summary
        : { total: 0, created: 0, updated: 0, errors: 0, noChange: 0 },
    rows: Array.isArray(row.rows) ? row.rows : [],
  };
}

export default function CampaignProspectsTab({
  session,
  profile,
  selectedTenantScope,
  campaign,
  teamUsers = [],
  callFields = [],
  campaignLeads = [],
  isAgent,
  onReloadAll,
  onNotify,
}) {
  const [prospectMode, setProspectMode] = useState("add_new"); // "add_new" | "upload_csv" | "api"

  const canDeleteImportLog = [
    "super_admin",
    "admin",
    "tenant_admin",
  ].includes(profile?.role);

  const [leadForm, setLeadForm] = useState({
    name: "",
    phone: "",
    email: "",
    notes: "",
    assigned_to: "",
    custom_fields: {},
  });

  const [activeFileName, setActiveFileName] = useState("");
  const [activeBatchId, setActiveBatchId] = useState(null);
  const [csvHeaders, setCsvHeaders] = useState([]);
  const [csvRawRows, setCsvRawRows] = useState([]);
  const [columnMapping, setColumnMapping] = useState({});
  const [uniqueFieldKey, setUniqueFieldKey] = useState("phone");
  const [importingRows, setImportingRows] = useState(false);

  const [importLogs, setImportLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [selectedLogId, setSelectedLogId] = useState(null);
  const [selectedErrorRowNums, setSelectedErrorRowNums] = useState([]);

  const [apiSamplePayload, setApiSamplePayload] = useState(() =>
    buildDefaultTwoLeadPayload(teamUsers)
  );
  const [apiPayloadCustomized, setApiPayloadCustomized] = useState(false);

  useEffect(() => {
    if (!apiPayloadCustomized) {
      setApiSamplePayload(buildDefaultTwoLeadPayload(teamUsers));
    }
  }, [teamUsers, campaign?.id, apiPayloadCustomized]);

  // API key for this campaign (shown to company admins only; calculated on the server).
  const canSeeApiKey = ["super_admin", "admin", "tenant_admin"].includes(
    String(profile?.role || "").toLowerCase()
  );
  const [apiKey, setApiKey] = useState("");
  const [apiBaseUrl, setApiBaseUrl] = useState("");
  const [apiKeyError, setApiKeyError] = useState("");
  const [apiKeyVisible, setApiKeyVisible] = useState(false);

  useEffect(() => {
    setApiKey("");
    setApiKeyError("");
    setApiKeyVisible(false);
    if (prospectMode !== "api" || !canSeeApiKey) return;
    if (!session?.access_token || !campaign?.id) return;
    let cancelled = false;
    (async () => {
      const res = await safeJsonFetch(
        `/api/campaigns/${encodeURIComponent(campaign.id)}/ingest-key`,
        { headers: { Authorization: `Bearer ${session.access_token}` } }
      );
      if (cancelled) return;
      if (res.ok && res.data?.key) {
        setApiKey(String(res.data.key));
        setApiBaseUrl(String(res.data.base_url || ""));
      } else {
        setApiKeyError(res.data?.error || "Could not load the API key.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [prospectMode, canSeeApiKey, session?.access_token, campaign?.id]);

  const loadImportLogsFromDb = useCallback(async () => {
    if (!session?.access_token || !campaign?.id) return;
    setLoadingLogs(true);
    try {
      const res = await safeJsonFetch(
        `/api/campaigns/${encodeURIComponent(campaign.id)}/import-logs`,
        {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }
      );
      if (res.ok && Array.isArray(res.data?.logs)) {
        setImportLogs(res.data.logs.map(normalizeDbLog));
      }
    } finally {
      setLoadingLogs(false);
    }
  }, [session?.access_token, campaign?.id]);

  useEffect(() => {
    loadImportLogsFromDb();
  }, [loadImportLogsFromDb]);

  const uniqueKeyOptions = useMemo(() => {
    const base = [
      { key: "phone", label: "Phone Number (phone)" },
      { key: "email", label: "Email (email)" },
      { key: "name", label: "Customer Name (name)" },
      { key: "serial_number", label: "Serial Number (serial_number)" },
    ];
    const seen = new Set(base.map((o) => o.key));
    for (const cf of callFields || []) {
      if (cf?.field_key && !seen.has(cf.field_key)) {
        seen.add(cf.field_key);
        base.push({
          key: cf.field_key,
          label: `${cf.label || cf.field_key} (${cf.field_key})`,
        });
      }
    }
    return base;
  }, [callFields]);

  const selectedLog = useMemo(
    () => importLogs.find((item) => item.id === selectedLogId) || null,
    [importLogs, selectedLogId]
  );

  const errorRowsInSelectedLog = useMemo(() => {
    if (!selectedLog || !Array.isArray(selectedLog.rows)) return [];
    return selectedLog.rows.filter((r) => r.status === "Error");
  }, [selectedLog]);

  // Large imports: show one small page of rows at a time.
  const LOG_ROWS_PER_PAGE = 50;
  const [logRowPage, setLogRowPage] = useState(1);
  const [logRowFilter, setLogRowFilter] = useState("all");
  useEffect(() => {
    setLogRowPage(1);
    setLogRowFilter("all");
  }, [selectedLogId]);
  const filteredLogRows = useMemo(() => {
    const rows = Array.isArray(selectedLog?.rows) ? selectedLog.rows : [];
    return logRowFilter === "errors"
      ? rows.filter((r) => r.status === "Error")
      : rows;
  }, [selectedLog, logRowFilter]);
  const logRowPageCount = Math.max(
    1,
    Math.ceil(filteredLogRows.length / LOG_ROWS_PER_PAGE)
  );
  const pagedLogRows = useMemo(() => {
    const page = Math.min(logRowPage, logRowPageCount);
    return filteredLogRows.slice(
      (page - 1) * LOG_ROWS_PER_PAGE,
      page * LOG_ROWS_PER_PAGE
    );
  }, [filteredLogRows, logRowPage, logRowPageCount]);

  function buildAutoMapping(headers = []) {
    const stdMap = {
      name: "std:name",
      customer_name: "std:name",
      full_name: "std:name",
      first_name: "std:name",
      phone: "std:phone",
      customer_number: "std:phone",
      mobile: "std:phone",
      mobile_phone: "std:phone",
      email: "std:email",
      notes: "std:notes",
      source: "std:source",
      lead_source: "std:source",
      leadsource: "std:source",
      user_id: "std:user_id",
      userid: "std:user_id",
      agent_user_id: "std:user_id",
      handler: "std:user_id",
    };
    const fieldKeys = new Set((callFields || []).map((f) => f.field_key));
    const nextMap = {};
    for (const h of headers) {
      const k = toKey(h);
      if (stdMap[k]) nextMap[h] = { target: stdMap[k], newFieldName: h };
      else if (fieldKeys.has(k)) nextMap[h] = { target: `custom:${k}`, newFieldName: h };
      else nextMap[h] = { target: "new_field", newFieldName: h };
    }
    return nextMap;
  }

  async function saveImportLogToDb(payload) {
    if (!session?.access_token || !campaign?.id) return null;
    const res = await safeJsonFetch(
      `/api/campaigns/${encodeURIComponent(campaign.id)}/import-logs`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          ...payload,
          tenant_id:
            profile?.role === "super_admin"
              ? selectedTenantScope || undefined
              : campaign?.tenant_id || profile?.tenant_id || undefined,
        }),
      }
    );
    if (res.ok && res.data?.log) {
      return normalizeDbLog(res.data.log);
    }
    return null;
  }

  async function patchImportLog(logId, updates) {
    if (!session?.access_token || !campaign?.id || !logId) return null;
    if (String(logId).startsWith("staged_")) return null;
    const res = await safeJsonFetch(
      `/api/campaigns/${encodeURIComponent(campaign.id)}/import-logs`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ log_id: logId, ...updates }),
      }
    ).catch(() => null);
    return res?.ok && res.data?.log ? normalizeDbLog(res.data.log) : null;
  }

  // While any import is Processing, refresh history every 10s.
  const hasProcessingImport = importLogs.some(
    (l) => l.status === "Processing" && !l.isStale
  );
  useEffect(() => {
    if (!hasProcessingImport) return;
    const t = setInterval(() => loadImportLogsFromDb(), 10000);
    return () => clearInterval(t);
  }, [hasProcessingImport, loadImportLogsFromDb]);

  function handleCsvFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCsvRows(String(reader.result || ""));
      const nextMap = buildAutoMapping(parsed.headers);
      const batchId = `staged_${Date.now()}`;

      setActiveFileName(file.name);
      setActiveBatchId(batchId);
      setCsvHeaders(parsed.headers);
      setCsvRawRows(parsed.rows);
      setColumnMapping(nextMap);
      setSelectedLogId(batchId);
      setSelectedErrorRowNums([]);

      const pendingEntry = {
        id: batchId,
        fileName: file.name,
        uploadedByName: profile?.full_name || profile?.email || "User",
        uploadedByRole: profile?.role || "staff",
        createdAt: new Date().toISOString(),
        status: "Pending Mapping",
        uniqueKey: uniqueFieldKey,
        headers: parsed.headers,
        rawRows: parsed.rows,
        columnMapping: nextMap,
        summary: {
          total: parsed.rows.length,
          created: 0,
          updated: 0,
          errors: 0,
          noChange: 0,
        },
        rows: [],
      };
      setImportLogs((prev) => [
        pendingEntry,
        ...prev.filter((item) => !String(item.id).startsWith("staged_")),
      ]);
      onNotify?.(
        `Selected "${file.name}" (${parsed.rows.length} rows). Complete mapping and click Upload to import. You can leave this page — the file stays under Previous Imports as "Pending Mapping".`
      );

      // Save the staged file to the database so it survives page changes.
      saveImportLogToDb({
        file_name: file.name,
        status: "Pending Mapping",
        unique_key: uniqueFieldKey,
        summary: {
          total: parsed.rows.length,
          created: 0,
          updated: 0,
          errors: 0,
          noChange: 0,
        },
        rows: [],
        headers: parsed.headers,
        raw_rows: parsed.rows,
        column_mapping: nextMap,
      })
        .then((dbLog) => {
          if (!dbLog) return;
          setImportLogs((prev) =>
            prev.map((item) => (item.id === batchId ? dbLog : item))
          );
          setActiveBatchId((cur) => (cur === batchId ? dbLog.id : cur));
          setSelectedLogId((cur) => (cur === batchId ? dbLog.id : cur));
        })
        .catch(() => {});
    };
    reader.readAsText(file);
  }

  function handleCancelStagedUpload() {
    const cancelId = activeBatchId;
    if (
      cancelId &&
      !String(cancelId).startsWith("staged_") &&
      session?.access_token &&
      campaign?.id
    ) {
      safeJsonFetch(
        `/api/campaigns/${encodeURIComponent(
          campaign.id
        )}/import-logs?log_id=${encodeURIComponent(cancelId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${session.access_token}` },
        }
      ).catch(() => {});
    }
    setImportLogs((prev) => prev.filter((item) => item.id !== activeBatchId));
    setActiveFileName("");
    setActiveBatchId(null);
    setCsvHeaders([]);
    setCsvRawRows([]);
    setColumnMapping({});
    setSelectedLogId(null);
    setSelectedErrorRowNums([]);
  }

  function handleSelectPreviousImport(entry) {
    setSelectedLogId(entry.id);
    setSelectedErrorRowNums([]);
    if (entry.status === "Pending Mapping") {
      setActiveFileName(entry.fileName);
      setActiveBatchId(entry.id);
      setCsvHeaders(entry.headers || []);
      setCsvRawRows(entry.rawRows || []);
      setColumnMapping(entry.columnMapping || buildAutoMapping(entry.headers || []));
      if (entry.uniqueKey) setUniqueFieldKey(entry.uniqueKey);
    }
  }

  async function handleDeleteImportLog(entryId) {
    if (!canDeleteImportLog || !campaign?.id) return;
    if (String(entryId).startsWith("staged_")) {
      setImportLogs((prev) => prev.filter((item) => item.id !== entryId));
      return;
    }

    if (session?.access_token) {
      const res = await safeJsonFetch(
        `/api/campaigns/${encodeURIComponent(campaign.id)}/import-logs?log_id=${encodeURIComponent(
          entryId
        )}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${session.access_token}` },
        }
      );
      if (!res.ok) {
        onNotify?.(res.data?.error || "Failed to delete import log.");
        return;
      }
    }

    setImportLogs((prev) => prev.filter((item) => item.id !== entryId));
    if (selectedLogId === entryId) {
      setSelectedLogId(null);
      setSelectedErrorRowNums([]);
    }
    onNotify?.("Deleted import log from database.");
  }

  // Column-mapping checks: one field per column, and "Create New Field" can
  // never reuse a name that already exists (standard or campaign field).
  const mappingIssues = useMemo(() => {
    const RESERVED = new Set([
      "name", "customer_name", "phone", "customer_number", "mobile", "email",
      "notes", "status", "source", "lead_source", "user_id", "assigned_to", "follow_up_at",
      "disposition", "project_id", "campaign_id",
    ]);
    const existingNames = new Set();
    for (const cf of callFields || []) {
      const a = toKey(cf.field_key);
      const b = toKey(cf.label);
      if (a) existingNames.add(a);
      if (b) existingNames.add(b);
    }
    const issues = {};
    const byTarget = {};
    for (const h of csvHeaders || []) {
      const entry = columnMapping[h];
      if (!entry || entry.target === "ignore") continue;
      let tKey = entry.target;
      if (entry.target === "new_field") {
        const nk = toKey(entry.newFieldName || h);
        if (!nk) {
          issues[h] = "Enter a name for the new field.";
          continue;
        }
        if (RESERVED.has(nk) || existingNames.has(nk)) {
          issues[h] = `Field "${entry.newFieldName || h}" already exists. Choose a different name, or map this column to the existing field.`;
          continue;
        }
        tKey = `new:${nk}`;
      }
      (byTarget[tKey] = byTarget[tKey] || []).push(h);
    }
    for (const [tKey, cols] of Object.entries(byTarget)) {
      if (cols.length > 1) {
        for (const h of cols) {
          issues[h] = `Same field is selected for more than one column (${cols.join(", ")}). Choose a different field.`;
        }
      }
    }
    return issues;
  }, [csvHeaders, columnMapping, callFields]);
  const hasMappingIssues = Object.keys(mappingIssues).length > 0;

  const stoppedLogIdsRef = useRef(new Set());

  async function handleStopImport(entry) {
    if (!entry?.id) return;
    if (
      !(await confirmDialog(
        `Stop importing "${entry.fileName}"? Rows already imported are kept. You can upload the file again later (no duplicates).`
      ))
    ) {
      return;
    }
    stoppedLogIdsRef.current.add(String(entry.id));
    const summary = { ...(entry.summary || {}), stopped_by_user: true };
    await patchImportLog(entry.id, { status: "Partially Imported", summary });
    setImportLogs((prev) =>
      prev.map((l) =>
        l.id === entry.id ? { ...l, status: "Partially Imported", summary } : l
      )
    );
    onNotify?.(`Import of "${entry.fileName}" stopped. You can now upload another file.`);
    await loadImportLogsFromDb();
  }

  async function handleImportCsv(e) {
    e.preventDefault();
    if (!session?.access_token || !campaign?.id || csvRawRows.length === 0) return;
    if (importingRows) return; // double-click guard
    if (hasMappingIssues) {
      onNotify?.(
        `Fix the column mapping first: ${Object.values(mappingIssues)[0]}`
      );
      return;
    }

    const stagedName = activeFileName || "";
    const running = importLogs.find(
      (l) =>
        l.status === "Processing" &&
        !l.isStale &&
        l.fileName === stagedName &&
        l.id !== activeBatchId
    );
    if (running) {
      onNotify?.(
        `"${stagedName}" is already being imported. Please wait for it to finish — check Previous Imports.`
      );
      return;
    }
    const recentSame = importLogs.find(
      (l) =>
        l.status === "Imported" &&
        l.fileName === stagedName &&
        Number(l.summary?.total || 0) === csvRawRows.length &&
        Date.now() - new Date(l.createdAt).getTime() < 24 * 60 * 60 * 1000
    );
    if (
      recentSame &&
      !(await confirmDialog(
        `"${stagedName}" with ${csvRawRows.length} rows was already imported in the last 24 hours. Import it again?`
      ))
    ) {
      return;
    }

    setImportingRows(true);
    let currentLogId = null;
    try {
      const effMapping = columnMapping;

      const newFields = [];
      const seenNewKeys = new Set();
      for (const h of csvHeaders) {
        const entry = effMapping[h];
        if (entry?.target === "new_field") {
          const cleanKey = toKey(entry.newFieldName || h);
          if (cleanKey && !seenNewKeys.has(cleanKey)) {
            seenNewKeys.add(cleanKey);
            newFields.push({
              field_key: cleanKey,
              label: String(entry.newFieldName || h).trim(),
              field_type: "text",
            });
          }
        }
      }

      const mappedRows = csvRawRows.map((rawRow, idx) => {
        const rowObj = {
          _row_number: idx + 1,
          _raw: rawRow,
          custom_fields: {},
        };
        for (const h of csvHeaders) {
          const val = rawRow[h];
          const entry = effMapping[h] || { target: "ignore" };
          if (entry.target === "ignore") continue;
          if (entry.target.startsWith("std:")) {
            rowObj[entry.target.replace("std:", "")] = val;
          } else if (entry.target.startsWith("custom:")) {
            const cKey = entry.target.replace("custom:", "");
            if (val !== "") rowObj.custom_fields[cKey] = val;
          } else if (entry.target === "new_field") {
            const nKey = toKey(entry.newFieldName || h);
            if (nKey && val !== "") rowObj.custom_fields[nKey] = val;
          }
        }
        return rowObj;
      });

      const existingByUnique = new Map();
      for (const existing of campaignLeads || []) {
        const exComp = extractComparableRecord(existing, uniqueFieldKey);
        if (exComp.uniqueVal && !existingByUnique.has(exComp.uniqueVal)) {
          existingByUnique.set(exComp.uniqueVal, existing);
        }
      }

      const validRowsToSend = [];
      const rowAuditList = [];
      let createdCount = 0;
      let updatedCount = 0;
      let noChangeCount = 0;
      let errorCount = 0;

      for (const r of mappedRows) {
        const rawPhone = String(r.phone || "").trim();
        const phoneDigits = getDigits(rawPhone);
        const comp = extractComparableRecord(r, uniqueFieldKey);
        const hasName = Boolean(String(r.name || "").trim());

        if ((rawPhone || uniqueFieldKey === "phone") && phoneDigits.length !== 10) {
          errorCount += 1;
          rowAuditList.push({
            rowNumber: r._row_number,
            raw: r._raw,
            name: r.name || "",
            phone: rawPhone,
            email: r.email || "",
            status: "Error",
            errorReason: `Invalid phone "${rawPhone || "empty"}" (${phoneDigits.length} digits; must be 10 digits).`,
          });
          continue;
        }

        if (!comp.uniqueVal) {
          errorCount += 1;
          rowAuditList.push({
            rowNumber: r._row_number,
            raw: r._raw,
            name: r.name || "",
            phone: rawPhone,
            email: r.email || "",
            status: "Error",
            errorReason: `Missing unique value for "${uniqueFieldKey}".`,
          });
          continue;
        }

        if (!hasName && phoneDigits.length !== 10) {
          errorCount += 1;
          rowAuditList.push({
            rowNumber: r._row_number,
            raw: r._raw,
            name: r.name || "",
            phone: rawPhone,
            email: r.email || "",
            status: "Error",
            errorReason: "Customer name or valid 10-digit phone is required.",
          });
          continue;
        }

        const matchedLead = existingByUnique.get(comp.uniqueVal);
        if (!matchedLead) {
          createdCount += 1;
          validRowsToSend.push(r);
          rowAuditList.push({
            rowNumber: r._row_number,
            raw: r._raw,
            name: r.name || "",
            phone: rawPhone,
            email: r.email || "",
            status: "Created",
            errorReason: "",
          });
        } else {
          const prevComp = extractComparableRecord(matchedLead, uniqueFieldKey);
          const rowSource = getLeadSource(r);
          const sameSource = !rowSource || rowSource === getLeadSource(matchedLead);
          if (prevComp.signature === comp.signature && sameSource) {
            noChangeCount += 1;
            rowAuditList.push({
              rowNumber: r._row_number,
              raw: r._raw,
              name: r.name || matchedLead.name || "",
              phone: rawPhone || matchedLead.phone || "",
              email: r.email || matchedLead.email || "",
              status: "No Change",
              errorReason: "",
            });
          } else {
            updatedCount += 1;
            validRowsToSend.push(r);
            rowAuditList.push({
              rowNumber: r._row_number,
              raw: r._raw,
              name: r.name || matchedLead.name || "",
              phone: rawPhone || matchedLead.phone || "",
              email: r.email || matchedLead.email || "",
              status: "Updated",
              errorReason: "",
            });
          }
        }
      }

      const fileName =
        activeFileName || `upload_${new Date().toISOString().slice(0, 10)}.csv`;

      // Mark this import as Processing in the database first, so the status is
      // visible even if the user moves to another page.
      let logId =
        activeBatchId && !String(activeBatchId).startsWith("staged_")
          ? activeBatchId
          : null;
      const startSummary = {
        total: mappedRows.length,
        created: 0,
        updated: 0,
        errors: errorCount,
        noChange: noChangeCount,
        processed: 0,
        to_send: validRowsToSend.length,
        last_progress_at: new Date().toISOString(),
      };
      if (logId) {
        await patchImportLog(logId, {
          status: "Processing",
          summary: startSummary,
          unique_key: uniqueFieldKey,
          column_mapping: columnMapping,
        });
      } else {
        const created = await saveImportLogToDb({
          file_name: fileName,
          status: "Processing",
          unique_key: uniqueFieldKey,
          summary: startSummary,
          rows: [],
          headers: csvHeaders,
          raw_rows: csvRawRows,
          column_mapping: columnMapping,
        });
        logId = created?.id || null;
      }
      currentLogId = logId;
      setImportLogs((prev) =>
        prev.map((item) =>
          item.id === activeBatchId || item.id === logId
            ? { ...item, id: logId || item.id, status: "Processing", summary: startSummary }
            : item
        )
      );

      if (validRowsToSend.length > UPLOAD_CHUNK_SIZE) {
        onNotify?.(
          `Import of "${fileName}" started (${validRowsToSend.length} rows). You can continue other work in the app — keep this browser tab open. Progress and the final result will appear under Previous Imports.`
        );
      }

      // Send rows in small chunks; use the SERVER's counts for the summary.
      let serverCreated = 0;
      let serverUpdated = 0;
      let serverErrors = 0;
      let processed = 0;
      let failedMessage = "";
      const cleanRows = validRowsToSend.map(({ _raw, ...rest }) => rest);
      for (let i = 0; i < cleanRows.length; i += UPLOAD_CHUNK_SIZE) {
        if (logId && stoppedLogIdsRef.current.has(String(logId))) {
          failedMessage = "Stopped by user.";
          break;
        }
        const chunk = cleanRows.slice(i, i + UPLOAD_CHUNK_SIZE);
        const res = await safeJsonFetch("/api/leads/upload", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            project_id: campaign.id,
            tenant_id:
              profile?.role === "super_admin"
                ? selectedTenantScope || undefined
                : campaign?.tenant_id || profile?.tenant_id || undefined,
            file_name: fileName,
            unique_field: uniqueFieldKey,
            new_fields: i === 0 ? newFields : [],
            rows: chunk,
          }),
        }).catch((err) => ({ ok: false, data: { error: err?.message } }));

        if (!res?.ok) {
          failedMessage =
            res?.data?.error ||
            `Upload stopped at row ${processed + 1} of ${cleanRows.length}.`;
          break;
        }
        serverCreated += Number(res.data?.created_count || 0);
        serverUpdated += Number(res.data?.updated_count || 0);
        serverErrors += Number(res.data?.error_count || 0);
        for (const er of res.data?.errors || []) {
          rowAuditList.push({
            rowNumber: er.row_number,
            raw: {},
            name: "",
            phone: er.raw || "",
            email: "",
            status: "Error",
            errorReason: er.reason || "Server rejected row",
          });
        }
        processed += chunk.length;
        if (logId && cleanRows.length > UPLOAD_CHUNK_SIZE) {
          patchImportLog(logId, {
            summary: {
              ...startSummary,
              created: serverCreated,
              updated: serverUpdated,
              errors: errorCount + serverErrors,
              processed,
              last_progress_at: new Date().toISOString(),
            },
          });
        }
      }

      if (validRowsToSend.length > 0) {
        createdCount = serverCreated;
        updatedCount = serverUpdated;
        errorCount += serverErrors;
      }

      if (failedMessage) {
        // Rows that were never sent: flag them so they can be downloaded and
        // re-uploaded (they show as Error / "Not imported").
        let sentSoFar = 0;
        let notImported = 0;
        for (const ar of rowAuditList) {
          if (ar.status === "Created" || ar.status === "Updated") {
            sentSoFar += 1;
            if (sentSoFar > processed) {
              ar.status = "Error";
              ar.errorReason = "Not imported (import stopped before this row).";
              notImported += 1;
            }
          }
        }
        errorCount += notImported;
        const partialSummary = {
          total: mappedRows.length,
          created: createdCount,
          updated: updatedCount,
          errors: errorCount,
          noChange: noChangeCount,
          processed,
          not_imported: notImported,
        };
        if (logId) {
          await patchImportLog(logId, {
            status: "Partially Imported",
            summary: partialSummary,
            rows: rowAuditList,
          });
        }
        onNotify?.(
          `Import of "${fileName}" stopped: ${failedMessage} Imported ${processed} of ${validRowsToSend.length} rows. Re-uploading the same file is safe — existing phones are updated, not duplicated.`
        );
        await loadImportLogsFromDb();
        await onReloadAll?.();
        return;
      }

      const summaryObj = {
        total: mappedRows.length,
        created: createdCount,
        updated: updatedCount,
        errors: errorCount,
        noChange: noChangeCount,
        processed,
      };
      const finalPayload = {
        file_name: fileName,
        status: "Imported",
        unique_key: uniqueFieldKey,
        summary: summaryObj,
        rows: rowAuditList,
        headers: csvHeaders,
        raw_rows: csvRawRows,
        column_mapping: columnMapping,
      };
      const savedDbLog = logId
        ? await patchImportLog(logId, finalPayload)
        : await saveImportLogToDb(finalPayload);

      const completedEntry = savedDbLog || {
        id: `imp_${Date.now()}`,
        fileName,
        uploadedByName: profile?.full_name || profile?.email || "User",
        uploadedByRole: profile?.role || "staff",
        createdAt: new Date().toISOString(),
        status: "Imported",
        uniqueKey: uniqueFieldKey,
        headers: csvHeaders,
        rawRows: csvRawRows,
        columnMapping,
        summary: summaryObj,
        rows: rowAuditList,
      };

      setImportLogs((prev) => [
        completedEntry,
        ...prev.filter(
          (item) => item.id !== activeBatchId && item.id !== completedEntry.id
        ),
      ]);
      setSelectedLogId(completedEntry.id);
      setSelectedErrorRowNums(
        rowAuditList.filter((r) => r.status === "Error").map((r) => r.rowNumber)
      );

      setActiveFileName("");
      setActiveBatchId(null);
      setCsvHeaders([]);
      setCsvRawRows([]);
      setColumnMapping({});

      onNotify?.(
        `Imported "${completedEntry.fileName}" — Total: ${summaryObj.total}, Created: ${summaryObj.created}, Updated: ${summaryObj.updated}, Errors: ${summaryObj.errors}, No Change: ${summaryObj.noChange}.`
      );
      await onReloadAll?.();
      await loadImportLogsFromDb();
    } catch (err) {
      // Never leave an import stuck on "Processing" if something throws.
      if (currentLogId) {
        await patchImportLog(currentLogId, {
          status: "Partially Imported",
          summary: {
            total: csvRawRows.length,
            created: 0,
            updated: 0,
            errors: csvRawRows.length,
            noChange: 0,
            processed: 0,
          },
        });
      }
      onNotify?.(
        `Import failed: ${err?.message || "unexpected error"}. Please check Previous Imports and try again.`
      );
      await loadImportLogsFromDb();
    } finally {
      setImportingRows(false);
    }
  }

  function handleDownloadFailedRowsCsv() {
    const chosenRows = errorRowsInSelectedLog.filter((r) =>
      selectedErrorRowNums.includes(r.rowNumber)
    );
    const targetRows = chosenRows.length > 0 ? chosenRows : errorRowsInSelectedLog;
    if (targetRows.length === 0) {
      onNotify?.("No failed rows available to download.");
      return;
    }

    const headers = [
      ...(selectedLog?.headers && selectedLog.headers.length > 0
        ? selectedLog.headers
        : ["name", "phone", "email"]),
      "error_reason",
    ];

    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...targetRows.map((r) =>
        headers
          .map((h) => {
            if (h === "error_reason") return escapeCsvCell(r.errorReason || "Validation failed");
            return escapeCsvCell(r.raw?.[h] ?? r[h] ?? "");
          })
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const baseName = String(selectedLog?.fileName || "failed_records").replace(/\.csv$/i, "");
    link.download = `${baseName}_failed_records.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify?.(`Downloaded ${targetRows.length} failed record(s) for re-upload.`);
  }

  function handleDownloadSampleWithUserId() {
    const csv = buildLeadCsvSample(teamUsers);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeSlug = String(campaign?.name || "campaign")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");
    link.href = url;
    link.download = `${safeSlug}_sample_leads.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify?.("Downloaded sample CSV including user_id column.");
  }

  async function handleCopy(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      onNotify?.(`Copied ${label}.`);
    } catch {
      onNotify?.(`Unable to copy ${label} automatically.`);
    }
  }

  async function handleAddSingle(e) {
    e.preventDefault();
    if (!session?.access_token || !campaign?.id) return;
    if (getDigits(leadForm.phone).length !== 10) {
      onNotify?.("Phone number must be exactly 10 digits.");
      return;
    }
    const res = await safeJsonFetch("/api/leads", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        ...leadForm,
        assigned_to: leadForm.assigned_to || null,
        project_id: campaign.id,
        tenant_id:
          profile?.role === "super_admin"
            ? selectedTenantScope || undefined
            : campaign?.tenant_id || profile?.tenant_id || undefined,
      }),
    });
    if (!res.ok) {
      onNotify?.(res.data?.error || "Failed to add prospect.");
      return;
    }
    setLeadForm({
      name: "",
      phone: "",
      email: "",
      notes: "",
      assigned_to: "",
      custom_fields: {},
    });
    onNotify?.(`Added prospect "${res.data.lead?.name || leadForm.name}".`);
    await onReloadAll?.();
  }

  if (isAgent) {
    return null;
  }

  const origin =
    configuredAppUrl() ||
    apiBaseUrl ||
    (typeof window !== "undefined" ? window.location.origin : "");
  const campaignIngestUrl = campaign?.id
    ? `${origin}/api/campaigns/${campaign.id}/ingest`
    : "/api/campaigns/<campaign_id>/ingest";

  const curlCommand = (() => {
    let compact = apiSamplePayload.replace(/\s+/g, " ").trim();
    try {
      compact = JSON.stringify(JSON.parse(apiSamplePayload));
    } catch {
      // keep trimmed payload
    }
    return `curl --location --request POST '${campaignIngestUrl}' --header 'Content-Type: application/json' --header 'x-ingest-key: ${apiKey || "YOUR_CAMPAIGN_API_KEY"}' --data-raw '${compact}'`;
  })();

  return (
    <div className="cpt-stack-14">
      <div
        className="cpt-bar"
      >
        <label className="cpt-label-sm">
          Lead Action:{" "}
          <select
            value={prospectMode}
            onChange={(e) => setProspectMode(e.target.value)}
            className="cpt-select-bar"
          >
            <option value="add_new">Add New</option>
            <option value="upload_csv">Upload CSV</option>
            <option value="api">API</option>
          </select>
        </label>
      </div>

      {prospectMode === "add_new" && (
        <div
          className="cpt-card-form"
        >
          <div
            className="cpt-card-head"
          >
            <div>
              <h4 className="cpt-title-md">
                Add New Prospect — {campaign.name}
              </h4>
              <div className="cpt-sub">
                Enter prospect contact details and optional campaign fields below.
              </div>
            </div>
            <span className="cpt-muted-sm">
              <strong className="cpt-req">*</strong> Required fields
            </span>
          </div>

          <form onSubmit={handleAddSingle} className="cpt-form">
            <div
              className="cpt-form-grid"
            >
              <label className="cpt-label">
                <span>
                  Name <span className="cpt-req">*</span>
                </span>
                <input
                  type="text"
                  placeholder="Enter customer name"
                  value={leadForm.name}
                  onChange={(e) => setLeadForm((f) => ({ ...f, name: e.target.value }))}
                  required
                  className="cpt-input"
                />
              </label>

              <label className="cpt-label">
                <span>
                  Phone Number (10 digits) <span className="cpt-req">*</span>
                </span>
                <input
                  type="tel"
                  placeholder="Enter 10-digit number"
                  value={leadForm.phone}
                  onChange={(e) => setLeadForm((f) => ({ ...f, phone: e.target.value }))}
                  required
                  className="cpt-input"
                />
              </label>

              <label className="cpt-label">
                <span>Email</span>
                <input
                  type="email"
                  placeholder="name@example.com"
                  value={leadForm.email}
                  onChange={(e) => setLeadForm((f) => ({ ...f, email: e.target.value }))}
                  className="cpt-input"
                />
              </label>

              <label className="cpt-label">
                <span>Assigned To</span>
                <select
                  value={leadForm.assigned_to}
                  onChange={(e) => setLeadForm((f) => ({ ...f, assigned_to: e.target.value }))}
                  className="cpt-input"
                >
                  <option value="">Unassigned Pool</option>
                  {teamUsers
                    .filter((u) =>
                      ["agent", "telecaller", "supervisor", "sv", "team_leader", "team_lead", "tl"].includes(
                        String(u?.role || "").trim().toLowerCase()
                      )
                    )
                    .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name || u.email} ({u.user_id || "—"})
                    </option>
                  ))}
                </select>
              </label>

              {(callFields || []).map((cf) => (
                <label key={cf.id || cf.field_key} className="cpt-label">
                  <span>{cf.label}</span>
                  <input
                    type="text"
                    placeholder={`Enter ${cf.label.toLowerCase()}`}
                    disabled={cf.is_editable === false}
                    value={leadForm.custom_fields[cf.field_key] || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLeadForm((f) => ({
                        ...f,
                        custom_fields: { ...f.custom_fields, [cf.field_key]: val },
                      }));
                    }}
                    className="cpt-input"
                  />
                </label>
              ))}
            </div>

            <label className="cpt-label">
              <span>Notes</span>
              <textarea
                rows={3}
                placeholder="Add context, call notes, or remarks..."
                value={leadForm.notes}
                onChange={(e) => setLeadForm((f) => ({ ...f, notes: e.target.value }))}
                className="cpt-input"
              />
            </label>

            <div
              className="cpt-form-actions"
            >
              <button
                type="submit"
                className="cpt-btn-save"
              >
                Save Prospect
              </button>
            </div>
          </form>
        </div>
      )}

      {prospectMode === "upload_csv" && (
        <div className="cpt-stack-16">
          <div
            className="cpt-panel"
          >
            <div
              className="cpt-row"
            >
              <div>
                <h4 className="cpt-h">Import Prospects — {campaign.name}</h4>
                <div className="cpt-sub-2">
                  Validates 10-digit phone numbers and unique parameter to classify Created, Updated,
                  No Change, or Error rows.
                </div>
              </div>

              <label className="cpt-label-sm">
                Unique Key:{" "}
                <select
                  value={uniqueFieldKey}
                  onChange={(e) => setUniqueFieldKey(e.target.value)}
                  className="cpt-select-sm"
                >
                  {uniqueKeyOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="cpt-row-2">
              <input aria-label="CSV file" type="file" accept=".csv,text/csv" onChange={handleCsvFileChange} />
              <button
                type="button"
                onClick={handleDownloadSampleWithUserId}
                className="cpt-btn-plain"
              >
                Download Sample CSV
              </button>
            </div>

            {csvHeaders.length > 0 && (
              <form
                onSubmit={handleImportCsv}
                className="cpt-section"
              >
                <div className="cpt-strong-sm">
                  Column Mapping — {activeFileName} ({csvRawRows.length} rows)
                </div>

                {csvHeaders.map((h) => {
                  const entry = columnMapping[h] || { target: "ignore", newFieldName: h };
                  return (
                    <div
                      key={h}
                      className="cpt-row-sm"
                    >
                      <code className="cpt-code">{h}</code>
                      <span>→</span>
                      <select aria-label="Map this CSV column to"
                        value={entry.target}
                        aria-invalid={mappingIssues[h] ? true : undefined}
                              className="cpt-map-select"
                        onChange={(e) =>
                          setColumnMapping((prev) => ({
                            ...prev,
                            [h]: { ...entry, target: e.target.value },
                          }))
                        }
                      >
                        <option value="std:name">Customer Name</option>
                        <option value="std:phone">Phone</option>
                        <option value="std:email">Email</option>
                        <option value="std:user_id">Assigned User ID (user_id)</option>
                        <option value="std:notes">Notes</option>
                        <option value="std:source">Lead Source</option>
                        {(callFields || []).filter((cf) => cf.field_key !== "lead_source").map((cf) => (
                          <option key={cf.id || cf.field_key} value={`custom:${cf.field_key}`}>
                            {cf.label} ({cf.field_key})
                          </option>
                        ))}
                        <option value="new_field">Create New Field</option>
                        <option value="ignore">Ignore</option>
                      </select>
                      {mappingIssues[h] && (
                        <span className="cpt-req-2">
                          {mappingIssues[h]}
                        </span>
                      )}
                      {entry.target === "new_field" && (
                        <input aria-label="New field label"
                          placeholder="New field label"
                          value={entry.newFieldName || h}
                          onChange={(e) =>
                            setColumnMapping((prev) => ({
                              ...prev,
                              [h]: { ...entry, newFieldName: e.target.value },
                            }))
                          }
                          className="cpt-input"
                        />
                      )}
                    </div>
                  );
                })}

                <div className="cpt-row-mt">
                  <button
                    type="submit"
                    disabled={importingRows || hasMappingIssues}
                    title={hasMappingIssues ? "Fix the highlighted column mapping first" : undefined}
                    className="cpt-btn-green"
                  >
                    {importingRows ? "Uploading..." : "Upload"}
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelStagedUpload}
                    className="cpt-btn-white"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>

          {selectedLog &&
            (selectedLog.status === "Imported" ||
              selectedLog.status === "Partially Imported") && (
            <div
              className="cpt-panel"
            >
              <div
                className="cpt-row-top"
              >
                <div>
                  <h4 className="cpt-h">Import Summary — {selectedLog.fileName}</h4>
                  <div className="cpt-sub-2">
                    Uploaded by <strong>{selectedLog.uploadedByName}</strong> (
                    <code>{selectedLog.uploadedByRole}</code>) · Unique key:{" "}
                    <code>{selectedLog.uniqueKey || "phone"}</code>
                  </div>
                </div>

                {errorRowsInSelectedLog.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadFailedRowsCsv}
                    className="cpt-btn-danger"
                  >
                    Download Selected Failed CSV (
                    {selectedErrorRowNums.length > 0
                      ? selectedErrorRowNums.length
                      : errorRowsInSelectedLog.length}
                    )
                  </button>
                )}
              </div>

              <div
                className="cpt-stats"
              >
                <span>Total: {selectedLog.summary?.total ?? 0}</span>
                <span className="cpt-ok">
                  Created: {selectedLog.summary?.created ?? 0}
                </span>
                <span className="cpt-info">
                  Updated: {selectedLog.summary?.updated ?? 0}
                </span>
                <span className="cpt-bad">
                  Errors: {selectedLog.summary?.errors ?? 0}
                </span>
                <span className="cpt-neutral">
                  No Change: {selectedLog.summary?.noChange ?? 0}
                </span>
              </div>

              <div
                className="cpt-row-sm-2"
              >
                <select aria-label="Import log row filter"
                  value={logRowFilter}
                  onChange={(e) => {
                    setLogRowFilter(e.target.value);
                    setLogRowPage(1);
                  }}
                >
                  <option value="all">All rows ({(selectedLog.rows || []).length})</option>
                  <option value="errors">
                    Errors / not imported only ({errorRowsInSelectedLog.length})
                  </option>
                </select>
                <span className="cpt-muted">
                  Showing{" "}
                  {filteredLogRows.length === 0
                    ? 0
                    : (Math.min(logRowPage, logRowPageCount) - 1) * LOG_ROWS_PER_PAGE + 1}
                  –
                  {Math.min(
                    Math.min(logRowPage, logRowPageCount) * LOG_ROWS_PER_PAGE,
                    filteredLogRows.length
                  )}{" "}
                  of {filteredLogRows.length}
                </span>
                <button
                  type="button"
                  disabled={logRowPage <= 1}
                  onClick={() => setLogRowPage((n) => Math.max(1, n - 1))}
                >
                  ‹ Prev
                </button>
                <span>
                  Page {Math.min(logRowPage, logRowPageCount)} / {logRowPageCount}
                </span>
                <button
                  type="button"
                  disabled={logRowPage >= logRowPageCount}
                  onClick={() => setLogRowPage((n) => Math.min(logRowPageCount, n + 1))}
                >
                  Next ›
                </button>
              </div>

              <div className="cpt-table-wrap">
              <table
                border="1"
                cellPadding="7"
                className="cpt-table cpt-table-sm"
              >
                <thead>
                  <tr className="cpt-thead">
                    <th className="cpt-pick">Pick</th>
                    <th>#</th>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Status</th>
                    <th>Error Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedLogRows.map((r) => {
                    const isErr = r.status === "Error";
                    return (
                      <tr key={r.rowNumber}>
                        <td data-label="Pick" className="cpt-center">
                          {isErr ? (
                            <input aria-label={`Select row ${r.rowNumber}`}
                              type="checkbox"
                              checked={selectedErrorRowNums.includes(r.rowNumber)}
                              onChange={() =>
                                setSelectedErrorRowNums((prev) =>
                                  prev.includes(r.rowNumber)
                                    ? prev.filter((x) => x !== r.rowNumber)
                                    : [...prev, r.rowNumber]
                                )
                              }
                            />
                          ) : (
                            "—"
                          )}
                        </td>
                        <td data-label="#">{r.rowNumber}</td>
                        <td data-label="Name">{r.name || "—"}</td>
                        <td data-label="Phone">{r.phone || "—"}</td>
                        <td data-label="Email">{r.email || "—"}</td>
                        <td data-label="Status">
                          <strong>{r.status}</strong>
                        </td>
                        <td data-label="Error Reason" className={isErr ? "cpt-cell-error" : "cpt-muted"}>
                          {r.errorReason || "—"}
                        </td>
                      </tr>
                    );
                  })}
                  {pagedLogRows.length === 0 && (
                    <tr>
                      <td className="cpt-empty" colSpan="7">No rows match this filter.</td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
            </div>
          )}

          <div
            className="cpt-panel-2"
          >
            <div className="cpt-row-head">
              <h4 className="cpt-h">Previous Imports</h4>
              <button
                type="button"
                disabled={loadingLogs}
                onClick={loadImportLogsFromDb}
                className="cpt-btn-plain-2"
              >
                {loadingLogs ? "Loading..." : "Refresh History"}
              </button>
            </div>
            <div className="cpt-muted-2">
              Displaying <strong>{importLogs.length}</strong> prospect upload(s) for{" "}
              <strong>{campaign.name}</strong> across all campaign staff.
            </div>

            <div className="cpt-table-wrap">
            <table
              border="1"
              cellPadding="8"
              className="cpt-table"
            >
              <thead>
                <tr className="cpt-thead">
                  <th>File</th>
                  <th>Uploaded By</th>
                  <th>Created</th>
                  <th>Summary</th>
                  <th>Status</th>
                  {canDeleteImportLog && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {importLogs.map((entry) => {
                  const isImported = entry.status === "Imported";
                  const isProcessing = entry.status === "Processing" && !entry.isStale;
                  const isPartial =
                    entry.status === "Partially Imported" ||
                    (entry.status === "Processing" && entry.isStale);
                  const statusLabel =
                    entry.status === "Processing" && entry.isStale
                      ? "Interrupted"
                      : entry.status;
                  return (
                    <tr key={entry.id}>
                      <td data-label="File">
                        <button
                          type="button"
                          onClick={() => handleSelectPreviousImport(entry)}
                          className="cpt-link"
                        >
                          {entry.fileName}
                        </button>
                      </td>
                      <td data-label="Uploaded By">
                        <strong>{entry.uploadedByName}</strong>{" "}
                        <span className="cpt-muted-sm">
                          ({entry.uploadedByRole})
                        </span>
                      </td>
                      <td data-label="Created">{new Date(entry.createdAt).toLocaleString()}</td>
                      <td data-label="Summary">
                        {isProcessing
                          ? `Importing… ${entry.summary?.processed ?? 0} / ${
                              entry.summary?.to_send ?? entry.summary?.total ?? 0
                            } rows sent`
                          : isPartial
                          ? `Stopped after ${entry.summary?.processed ?? 0} of ${
                              entry.summary?.to_send ?? entry.summary?.total ?? 0
                            } rows | Created ${entry.summary?.created ?? 0} | Updated ${
                              entry.summary?.updated ?? 0
                            } — re-upload is safe (no duplicates)`
                          : isImported
                          ? `Total ${entry.summary?.total ?? 0} | Created ${
                              entry.summary?.created ?? 0
                            } | Updated ${entry.summary?.updated ?? 0} | Errors ${
                              entry.summary?.errors ?? 0
                            } | No Change ${entry.summary?.noChange ?? 0}`
                          : `${entry.rawRows?.length ?? 0} row(s) awaiting mapping`}
                      </td>
                      <td data-label="Status">
                        <span
                          className={`cpt-badge${isImported ? " is-ok" : isProcessing ? " is-busy" : isPartial ? " is-bad" : ""}`}
                        >
                          {statusLabel}
                        </span>
                        {isProcessing && (
                          <button
                            type="button"
                            onClick={() => handleStopImport(entry)}
                            className="cpt-btn-stop"
                          >
                            Stop
                          </button>
                        )}
                      </td>
                      {canDeleteImportLog && (
                        <td data-label="Action">
                          <button
                            type="button"
                            onClick={() => handleDeleteImportLog(entry.id)}
                            className="cpt-btn-del"
                          >
                            Delete
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {importLogs.length === 0 && (
                  <tr>
                    <td className="cpt-empty" colSpan={canDeleteImportLog ? "6" : "5"}>
                      No previous CSV uploads recorded in the database for this campaign yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {prospectMode === "api" && (
        <div
          className="cpt-panel-narrow"
        >
          <div
            className="cpt-row-head-2"
          >
            <h4 className="cpt-h">API Ingest — {campaign.name}</h4>
          </div>
          <div className="cpt-muted-2">
            Send leads directly from your external tool or system via POST.{" "}
            <code>user_id</code> is optional per lead; sample uses this campaign&apos;s agent IDs. Blank means unassigned.
          </div>
          <div
            className="cpt-row-sm-3"
          >
            <code>POST {campaignIngestUrl}</code>
            <button
              type="button"
              onClick={() => handleCopy(curlCommand, "POST cURL command")}
              className="cpt-btn-blue"
            >
              Copy cURL (POST)
            </button>
          </div>
          {canSeeApiKey ? (
            <div className="cpt-muted-2">
              <div>
                <b>API key for this campaign</b> (keep it secret). Send it in the header{" "}
                <code>x-ingest-key</code>. It works for this campaign only.
              </div>
              {apiKey ? (
                <div className="cpt-row-sm-3">
                  <code>
                    {apiKeyVisible ? apiKey : "\u2022".repeat(24)}
                  </code>
                  <button
                    type="button"
                    onClick={() => setApiKeyVisible((v) => !v)}
                    className="cpt-btn-blue"
                  >
                    {apiKeyVisible ? "Hide" : "Show"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(apiKey, "API key")}
                    className="cpt-btn-blue"
                  >
                    Copy key
                  </button>
                </div>
              ) : (
                <div>{apiKeyError || "Loading API key..."}</div>
              )}
            </div>
          ) : (
            <div className="cpt-muted-2">
              Ask your company admin for this campaign&apos;s API key.
            </div>
          )}
          <textarea aria-label="API sample payload"
            rows={10}
            value={apiSamplePayload}
            onChange={(e) => {
              setApiPayloadCustomized(true);
              setApiSamplePayload(e.target.value);
            }}
            className="cpt-textarea"
          />
        </div>
      )}
    </div>
  );
}
