"use client";

import HeaderIcon from "@/app/components/HeaderIcon";
import { confirmDialog } from "@/lib/confirmDialog";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import HelpGuideModal from "@/app/components/HelpGuideModal";
import ChatAvailability, { chatGoOffline } from "@/app/components/ChatAvailability";
import ChatNotifier from "@/app/components/ChatNotifier";
import { BRAND, DEFAULT_LOGO_PLACES, normalizeLogoPlaces } from "@/lib/brand";

const ROLE_META = {
  super_admin: { label: "Super Admin", bg: "#ede9fe", color: "#5b21b6", border: "#c4b5fd" },
  platform_ops: { label: "Platform Ops", bg: "#e0f2fe", color: "#075985", border: "#7dd3fc" },
  admin: { label: "Admin", bg: "#dbeafe", color: "#1e40af", border: "#93c5fd" },
  tenant_admin: { label: "Tenant Admin", bg: "#dbeafe", color: "#1e40af", border: "#93c5fd" },
  manager: { label: "Manager", bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
  supervisor: { label: "Supervisor", bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
  team_leader: { label: "Team Leader", bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
  agent: { label: "Telecaller", bg: "#dcfce7", color: "#166534", border: "#86efac" },
};

const TAB_ICONS = {
  "Platform Setup": "globe",
  "Account Setup": "settings",
  "Tenants & Licenses": "building",
  "Team & Licenses": "team",
  "Reports": "reports",
  "Campaigns": "campaigns",
  "Prospects": "search",
  "Follow-Ups": "clock",
  "Chat": "chat",
  "Settings / Rules": "settings",
  "Dialer": "call",
  "Profile": "user",
};

const PHONE_ORDER = ["Dialer", "Prospects", "Follow-Ups", "Chat", "Campaigns", "Reports"];
const phoneRank = (tab) => {
  const i = PHONE_ORDER.indexOf(tab);
  return i < 0 ? PHONE_ORDER.length : i;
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
  // Inside the Android app the native screen already leaves room for the phone's bottom bar; mark it so CSS adds none.
  useEffect(() => {
    if (/CallLeadApp\//.test(navigator.userAgent)) document.documentElement.classList.add("cl-app");
  }, []);
  const [signingOut, setSigningOut] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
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
    if (document.documentElement.dataset.clCall && !(await confirmDialog("A call timer is running. Sign out without saving this call?"))) return;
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

  // Phones use a bottom bar: up to 5 items, the rest go under "More".
  const ordered = [...(tabs || [])].sort((a, b) => phoneRank(a) - phoneRank(b));
  const mainTabs = ordered.length > 5 ? ordered.slice(0, 4) : ordered;
  const moreTabs = ordered.slice(mainTabs.length);

  function bottomButton(tab) {
    const isLocked = disabledSet.has(tab);
    return (
      <button
        key={tab}
        type="button"
        className="cl-bnav-btn"
        aria-current={activeTab === tab ? "page" : undefined}
        aria-disabled={isLocked}
        onClick={() => {
          setMoreOpen(false);
          onSelectTab?.(tab);
        }}
      >
        <HeaderIcon name={isLocked ? "lock" : TAB_ICONS[tab] || "more"} />
        <span>{tab}</span>
      </button>
    );
  }

  return (
    <>
      <header className="cl-hdr">
        <div className="cl-hdr-top">
          {logoPlaces.app && (
            <div className="cl-hdr-logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={BRAND.logos.web} alt={BRAND.product} width={130} height={32} className="ix-46" />
            </div>
          )}
          {profile?.tenant_name && (
            <div className="cl-tenant" title={profile.tenant_name}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {profile.tenant_logo && <img decoding="async" src={profile.tenant_logo} alt="" style={{ display: "block", maxWidth: "100%", maxHeight: 40, marginBottom: 4 }} />}
              {profile.tenant_name}
            </div>
          )}
          <span className="cl-avatar" aria-hidden="true">
            {initialsOf(profile)}
          </span>

          <div className="cl-hdr-id">
            <div className="cl-hdr-who">
              <span className="cl-hdr-name">{profile?.full_name || profile?.email || "User"}</span>
              <span className="cl-role-text">{meta.label}</span>
            </div>
            <div className="cl-hdr-meta">
              <span className="cl-ib" role="img" title={meta.label} aria-label={meta.label} style={{ background: meta.bg, color: meta.color, borderColor: meta.border }}>
                <HeaderIcon name="user" />
              </span>
              {mobileOnline && (
                <span className="cl-ib cl-ib--on" role="img" title="Mobile online: your Android phone is signed in" aria-label="Mobile online">
                  <HeaderIcon name="phone" />
                </span>
              )}
              <ChatAvailability profile={profile} />
              <ChatNotifier profile={profile} activeTab={activeTab} onOpen={() => onSelectTab?.("Chat")} />
              {profile?.email && <span className="cl-hdr-email">{profile.email}</span>}
            </div>
          </div>

          <div className="cl-hdr-actions">
            <button
              type="button"
              className="cl-ib" title="Help"
              onClick={() => setHelpOpen(true)}
              aria-label="Open Help Guide"
            >
              <HeaderIcon name="help" />
            </button>

            <button
              type="button"
              className="cl-ib" title={signingOut ? "Signing out..." : "Logout"}
              onClick={handleLogout}
              disabled={signingOut}
              aria-label="Logout"
            >
              <HeaderIcon name="logout" />
            </button>
          </div>
        </div>

        <nav className="cl-tabs" ref={stripRef} aria-label="Workspace sections">
          {(tabs || []).map((tab) => {
            const isActive = activeTab === tab;
            const isLocked = disabledSet.has(tab);
            return (
              <button
                key={tab}
                type="button"
                className="cl-tab"
                aria-current={isActive ? "page" : undefined}
                aria-disabled={isLocked}
                onClick={() => onSelectTab?.(tab)}
              >
                <HeaderIcon name={isLocked ? "lock" : TAB_ICONS[tab] || "more"} />
                <span>{tab}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <nav className="cl-bnav" aria-label="Workspace sections">
        {moreOpen && moreTabs.length > 0 && <div className="cl-bnav-sheet">{moreTabs.map(bottomButton)}</div>}
        {mainTabs.map(bottomButton)}
        {moreTabs.length > 0 && (
          <button
            type="button"
            className="cl-bnav-btn"
            aria-expanded={moreOpen}
            aria-current={moreTabs.includes(activeTab) ? "page" : undefined}
            onClick={() => setMoreOpen((v) => !v)}
          >
            <HeaderIcon name="more" />
            <span>More</span>
          </button>
        )}
      </nav>

      <HelpGuideModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        role={roleKey}
      />
    </>
  );
}
