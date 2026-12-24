"use client";

import HeaderIcon from "@/app/components/HeaderIcon";
import { isClosedStatusLike } from "@/lib/dispositionConfig";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { canRoleSeeFollowUpAlerts } from "@/lib/hierarchy";

function getCustomFields(lead) {
  return lead?.custom_fields && typeof lead.custom_fields === "object"
    ? lead.custom_fields
    : {};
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

function getFollowUpTimestampMs(lead) {
  const raw = lead?.follow_up_at || lead?.followUpAt || "";
  if (!raw) return null;
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function getLeadKey(lead) {
  const fuMs = getFollowUpTimestampMs(lead);
  return `${lead?.id || ""}:${fuMs || ""}`;
}

export default function FollowUpAlertsBanner({
  profile,
  leads = [],
  teamUsers = [],
  activeProjects = [],
  selectedProjectId = "",
  onOpenFollowUpLead,
}) {
  const isAgent = profile?.role === "agent";
  const canShowAlerts = useMemo(
    () => canRoleSeeFollowUpAlerts(profile?.role),
    [profile?.role]
  );

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [dismissedKeys, setDismissedKeys] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const audioCtxRef = useRef(null);
  const lastAlertedDueIdsRef = useRef(new Set());

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => clearInterval(interval);
  }, []);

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

  const playReminderSound = useCallback(() => {
    if (!soundEnabled || !canShowAlerts || typeof window === "undefined") return;
    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContextClass();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const notes = [880, 1174.66];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);

        gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(
          0.12,
          now + idx * 0.14 + 0.02
        );
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          now + idx * 0.14 + 0.13
        );

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.14);
      });
    } catch {
      // Ignore browser autoplay restrictions until user interacts
    }
  }, [soundEnabled, canShowAlerts]);

  const activeFollowUpLeads = useMemo(() => {
    if (!canShowAlerts) return [];
    const dismissedSet = new Set(dismissedKeys);
    return (leads || [])
      .filter((lead) => {
        if (!lead || lead.is_deleted) return false;
        if (isClosedStatusLike(lead.status) || lead.is_closed) return false;
        if (isAgent && profile?.id && lead.assigned_to !== profile.id) {
          return false;
        }
        if (selectedProjectId && lead.project_id !== selectedProjectId) {
          return false;
        }
        const fuMs = getFollowUpTimestampMs(lead);
        if (!fuMs) return false;
        // Only due / overdue follow-ups are shown; future ones appear when due.
        if (fuMs > nowMs) return false;
        if (dismissedSet.has(getLeadKey(lead))) return false;
        return true;
      })
      .sort((a, b) => {
        const aMs = getFollowUpTimestampMs(a) || Number.POSITIVE_INFINITY;
        const bMs = getFollowUpTimestampMs(b) || Number.POSITIVE_INFINITY;
        return aMs - bMs;
      });
  }, [canShowAlerts, leads, dismissedKeys, isAgent, profile?.id, selectedProjectId, nowMs]);

  const dueNowLeads = useMemo(() => {
    if (!canShowAlerts) return [];
    return activeFollowUpLeads.filter((lead) => {
      const fuMs = getFollowUpTimestampMs(lead);
      return fuMs !== null && fuMs <= nowMs;
    });
  }, [canShowAlerts, activeFollowUpLeads, nowMs]);

  const upcomingLeads = useMemo(() => {
    if (!canShowAlerts) return [];
    return activeFollowUpLeads.filter((lead) => {
      const fuMs = getFollowUpTimestampMs(lead);
      return fuMs !== null && fuMs > nowMs;
    });
  }, [canShowAlerts, activeFollowUpLeads, nowMs]);

  useEffect(() => {
    if (!canShowAlerts) return;
    const currentDueIds = new Set(dueNowLeads.map((l) => getLeadKey(l)));
    let hasBrandNewDue = false;

    for (const key of currentDueIds) {
      if (!lastAlertedDueIdsRef.current.has(key)) {
        hasBrandNewDue = true;
      }
    }

    lastAlertedDueIdsRef.current = currentDueIds;

    if (hasBrandNewDue && soundEnabled) {
      playReminderSound();
    }
  }, [canShowAlerts, dueNowLeads, soundEnabled, playReminderSound]);

  function handleDismissLead(lead) {
    const key = getLeadKey(lead);
    setDismissedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
  }

  function handleDismissAllDue() {
    const keys = dueNowLeads.map((l) => getLeadKey(l));
    setDismissedKeys((prev) => Array.from(new Set([...prev, ...keys])));
  }

  if (!canShowAlerts) {
    return null;
  }

  if (activeFollowUpLeads.length === 0) {
    return null;
  }

  const hasDue = dueNowLeads.length > 0;

  // Collapsed state: a small icon with the count. Click to see the details.
  if (!drawerOpen) {
    return (
      <div
        className="fux-float"
      >
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label={`${activeFollowUpLeads.length} follow-up reminders due. Click to view`}
          title={`${activeFollowUpLeads.length} follow-up(s) due`}
          className="fux-bell"
        >
          <HeaderIcon name="bell" />
          <span
            className="fux-count"
          >
            {activeFollowUpLeads.length}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Follow-up call reminders"
      className={`fux-panel${hasDue ? " is-due" : ""}`}
    >
      <div
        className="fux-bar-4"
      >
        <div
          className="fux-summary"
        >
          <span
            className={`fux-tag${hasDue ? " is-due" : ""}`}
          >
            {hasDue
              ? `${dueNowLeads.length} DUE NOW`
              : `${upcomingLeads.length} UPCOMING`}
          </span>

          <strong>
            {hasDue
              ? `Follow-up call due for ${dueNowLeads
                  .slice(0, 2)
                  .map((l) => l.name || l.phone || "Prospect")
                  .join(", ")}${
                  dueNowLeads.length > 2
                    ? ` +${dueNowLeads.length - 2} more`
                    : ""
                }`
              : `Next follow-up: ${
                  upcomingLeads[0]?.name ||
                  upcomingLeads[0]?.phone ||
                  "Prospect"
                } at ${new Date(
                  getFollowUpTimestampMs(upcomingLeads[0])
                ).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}`}
          </strong>
        </div>

        <div
          className="fux-actions"
        >
          {hasDue && typeof onOpenFollowUpLead === "function" && (
            <button
              type="button"
              onClick={() => { setDrawerOpen(false); onOpenFollowUpLead(dueNowLeads[0]); }}
              className="fux-btn-done-2"
            >
              Open Follow-Up Lead
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) {
                setTimeout(() => playReminderSound(), 30);
              }
            }}
            className="fux-btn-soft-2"
          >
            {soundEnabled ? "Sound On" : "Sound Off"}
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            className="fux-btn-white-4"
          >
            Minimise
          </button>

          {hasDue && (
            <button
              type="button"
              onClick={handleDismissAllDue}
              className="fux-btn-danger"
            >
              Dismiss Due
            </button>
          )}
        </div>
      </div>

      {drawerOpen && (
        <div
          className="fux-list"
        >
          {activeFollowUpLeads.map((lead) => {
            const fuMs = getFollowUpTimestampMs(lead);
            const isDue = fuMs !== null && fuMs <= nowMs;
            const proj = projectById[lead.project_id];
            const handler = userById[lead.assigned_to];
            const secDisp = getSecondaryDisposition(lead);

            return (
              <div
                key={getLeadKey(lead)}
                className={`fux-item${isDue ? " is-due" : ""}`}
              >
                <div
                  className="fux-row-3"
                >
                  <span
                    className={`fux-tag-sm${isDue ? " is-due" : ""}`}
                  >
                    {isDue ? "DUE" : "UPCOMING"}
                  </span>
                  <strong>{lead.name || lead.phone || "Unnamed Lead"}</strong>
                  {lead.disposition && (
                    <span className="fux-text">
                      · {lead.disposition}
                      {secDisp ? ` (${secDisp})` : ""}
                    </span>
                  )}
                  {proj?.name && (
                    <span className="fux-muted">· {proj.name}</span>
                  )}
                  {!isAgent && handler && (
                    <span className="fux-subtle">
                      · {handler.full_name || handler.email}
                    </span>
                  )}
                  <span
                    className={`fux-when${isDue ? " is-due" : ""}`}
                  >
                    · {fuMs ? new Date(fuMs).toLocaleString() : ""}
                  </span>
                </div>

                <div className="fux-row-6b">
                  {typeof onOpenFollowUpLead === "function" && (
                    <button
                      type="button"
                      onClick={() => { setDrawerOpen(false); onOpenFollowUpLead(lead); }}
                      className="fux-btn-done-3"
                    >
                      Open
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDismissLead(lead)}
                    className="fux-btn-soft-3"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
