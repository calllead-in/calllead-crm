"use client";

import { useEffect, useMemo, useState } from "react";
import { GUIDE_META, getAllowedGuideKeys } from "@/lib/guideAccess";
import agentGuide from "@/app/components/help/guides/agentGuide";
import tlGuide from "@/app/components/help/guides/tlGuide";
import svGuide from "@/app/components/help/guides/svGuide";
import tenantAdminGuide from "@/app/components/help/guides/tenantAdminGuide";
import superAdminGuide from "@/app/components/help/guides/superAdminGuide";

const GUIDE_MAP = {
  agent: agentGuide,
  tl: tlGuide,
  sv: svGuide,
  tenant_admin: tenantAdminGuide,
  super_admin: superAdminGuide,
};

export default function HelpGuideModal({ open, onClose, role }) {
  const allowedKeys = useMemo(() => getAllowedGuideKeys(role), [role]);
  const [activeKey, setActiveKey] = useState(allowedKeys[0] || "agent");

  useEffect(() => {
    if (!allowedKeys.includes(activeKey)) {
      setActiveKey(allowedKeys[0] || "agent");
    }
  }, [allowedKeys, activeKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeGuide = GUIDE_MAP[activeKey] || agentGuide;

  return (
    <div className="cl-pop-back"
      role="dialog"
      aria-modal="true"
      aria-label="Help and User Guide"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.55)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div className="cl-pop"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          width: "100%",
          maxWidth: "760px",
          maxHeight: "88vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 18px",
            borderBottom: "1px solid #e2e8f0",
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: "18px", color: "#0f172a" }}>
              {activeGuide.title}
            </h2>
            <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#64748b" }}>
              {activeGuide.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help guide"
            style={{
              border: "1px solid #cbd5e1",
              background: "#f8fafc",
              borderRadius: "8px",
              padding: "6px 12px",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Close
          </button>
        </div>

        {allowedKeys.length > 1 && (
          <div
            style={{
              display: "flex",
              gap: "8px",
              flexWrap: "wrap",
              padding: "10px 18px",
              borderBottom: "1px solid #e2e8f0",
              background: "#f8fafc",
            }}
          >
            {allowedKeys.map((key) => {
              const meta = GUIDE_META[key];
              const active = key === activeKey;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveKey(key)}
                  style={{
                    border: active ? "1px solid #2563eb" : "1px solid #cbd5e1",
                    background: active ? "#2563eb" : "#ffffff",
                    color: active ? "#ffffff" : "#334155",
                    borderRadius: "999px",
                    padding: "6px 12px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {meta.icon} {meta.label}
                </button>
              );
            })}
          </div>
        )}

        <div
          style={{
            padding: "16px 20px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          {activeGuide.sections.map((section) => (
            <section
              key={section.heading}
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: "10px",
                padding: "14px 16px",
                background: "#ffffff",
              }}
            >
              <h3 style={{ margin: "0 0 8px", fontSize: "15px", color: "#1e293b" }}>
                {section.heading}
              </h3>
              <ul style={{ margin: 0, paddingLeft: "18px", color: "#334155", lineHeight: 1.6, fontSize: "14px" }}>
                {section.items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
