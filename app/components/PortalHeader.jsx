"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import HelpGuideModal from "@/app/components/HelpGuideModal";
import ChatAvailability, { chatGoOffline } from "@/app/components/ChatAvailability";
import ChatNotifier from "@/app/components/ChatNotifier";
import { BRAND, DEFAULT_LOGO_PLACES, normalizeLogoPlaces } from "@/lib/brand";

const ROLE_META = {
  super_admin: { label: "Super Admin", bg: "#ede9fe", color: "#5b21b6", border: "#c4b5fd", icon: "🛡️" },
  platform_ops: { label: "Platform Ops", bg: "#e0f2fe", color: "#075985", border: "#7dd3fc", icon: "⚙️" },
  admin: { label: "Admin", bg: "#dbeafe", color: "#1e40af", border: "#93c5fd", icon: "🧭" },
  tenant_admin: { label: "Tenant Admin", bg: "#dbeafe", color: "#1e40af", border: "#93c5fd", icon: "🏢" },
  manager: { label: "Manager", bg: "#fef3c7", color: "#92400e", border: "#fcd34d", icon: "📊" },
  supervisor: { label: "Supervisor", bg: "#fef3c7", color: "#92400e", border: "#fcd34d", icon: "👁️" },
  team_leader: { label: "Team Leader", bg: "#fef3c7", color: "#92400e", border: "#fcd34d", icon: "👥" },
  agent: { label: "Telecaller", bg: "#dcfce7", color: "#166534", border: "#86efac", icon: "🎧" },
};

const TAB_ICONS = {
  "Platform Setup": "🌐",
  "Account Setup": "🧩",
  "Tenants & Licenses": "🏢",
  "Team & Licenses": "👥",
  Reports: "📈",
  Campaigns: "📋",
  Prospects: "🔎",
  "Follow-Ups": "⏰",
  Chat: "💬",
  "Settings / Rules": "🎛️",
  Dialer: "📞",
  Profile: "👤",
};

function initialsOf(profile) {
  const source = (profile?.full_name || profile?.email || "U").trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}

export default function PortalHeader({
  profile,
  tabs,
  disabledTabs = [],
  activeTab,
  onSelectTab,
  onBeforeSignOut,
  onSignedOut,
  mobileOnline = false,
}) {
  const [signingOut, setSigningOut] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const stripRef = useRef(null);
  // Logo on/off is set by the Super Admin (Account Setup > Company Details). Shown by default until the answer arrives.
  const [logoPlaces, setLogoPlaces] = useState(DEFAULT_LOGO_PLACES);
  useEffect(() => {
    let live = true;
    fetch("/api/brand")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d?.logo_places && setLogoPlaces(normalizeLogoPlaces(d.logo_places)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const roleKey = profile?.role || "agent";
  const meta = ROLE_META[roleKey] || ROLE_META.agent;
  const disabledSet = new Set(disabledTabs || []);

  // Keep the active tab visible when the strip scrolls on phones and tablets.
  useEffect(() => {
    const el = stripRef.current?.querySelector('[aria-current="page"]');
    el?.scrollIntoView?.({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [activeTab]);

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      // Must run while the login token still exists, so the server can close
      // this user's session record.
      await chatGoOffline();
      await onBeforeSignOut?.()?.catch?.(() => {});
      // scope "local": signing out on the phone must NOT revoke the laptop's login (and vice versa).
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      await onSignedOut?.();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <>
      <header className="s2c-hdr">
        {logoPlaces.app && (
          <div style={{ marginBottom: 8 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={BRAND.logos.full} alt={BRAND.product} width={130} height={32} style={{ height: 30, width: "auto", display: "block" }} />
          </div>
        )}
        <div className="s2c-hdr-top">
          <span className="s2c-avatar" aria-hidden="true">
            {initialsOf(profile)}
          </span>

          <div className="s2c-hdr-id">
            <span className="s2c-hdr-name">{profile?.full_name || profile?.email || "User"}</span>
            <div className="s2c-hdr-meta">
              <span
                className="s2c-role"
                style={{
                  "--role-bg": meta.bg,
                  "--role-color": meta.color,
                  "--role-border": meta.border,
                }}
              >
                <span aria-hidden="true">{meta.icon}</span>
                <span>{meta.label}</span>
              </span>
              {mobileOnline && (
                <span className="s2c-mobile-pill" title="Your Android phone is signed in and ready to receive actions">
                  <span className="s2c-mobile-dot" aria-hidden="true" />
                  Mobile Online
                </span>
              )}
              <ChatAvailability profile={profile} />
              <ChatNotifier profile={profile} activeTab={activeTab} onOpen={() => onSelectTab?.("Chat")} />
              {profile?.email && <span className="s2c-hdr-email">{profile.email}</span>}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              type="button"
              className="s2c-logout"
              onClick={() => setHelpOpen(true)}
              aria-label="Open Help Guide"
            >
              <span aria-hidden="true">❓</span>
              <span className="s2c-logout-label">Help</span>
            </button>

            <button
              type="button"
              className="s2c-logout"
              onClick={handleLogout}
              disabled={signingOut}
              aria-label="Logout"
            >
              <span aria-hidden="true">🚪</span>
              <span className="s2c-logout-label">{signingOut ? "Signing out..." : "Logout"}</span>
            </button>
          </div>
        </div>

        <nav className="s2c-tabs" ref={stripRef} aria-label="Workspace sections">
          {(tabs || []).map((tab) => {
            const isActive = activeTab === tab;
            const isLocked = disabledSet.has(tab);
            const icon = TAB_ICONS[tab] || "•";
            return (
              <button
                key={tab}
                type="button"
                className="s2c-tab"
                aria-current={isActive ? "page" : undefined}
                aria-disabled={isLocked}
                onClick={() => onSelectTab?.(tab)}
              >
                <span aria-hidden="true">{isLocked ? "🔒" : icon}</span>
                <span>{tab}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <HelpGuideModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        role={roleKey}
      />
    </>
  );
}
