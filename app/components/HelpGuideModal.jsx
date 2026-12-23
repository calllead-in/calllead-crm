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
    <div className="cl-pop-back ix-35"
      role="dialog"
      aria-modal="true"
      aria-label="Help and User Guide"
      onClick={onClose}
    >
      <div className="cl-pop ix-36"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="ix-37"
        >
          <div>
            <h2 className="ix-38">
              {activeGuide.title}
            </h2>
            <p className="ix-39">
              {activeGuide.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help guide"
            className="ix-40"
          >
            Close
          </button>
        </div>

        {allowedKeys.length > 1 && (
          <div
            className="ix-41"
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
                  {meta.label}
                </button>
              );
            })}
          </div>
        )}

        <div
          className="ix-42"
        >
          {activeGuide.sections.map((section) => (
            <section
              key={section.heading}
              className="ix-43"
            >
              <h3 className="ix-44">
                {section.heading}
              </h3>
              <ul className="ix-45">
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
