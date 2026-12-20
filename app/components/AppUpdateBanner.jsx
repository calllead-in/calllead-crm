"use client";
import React, { useEffect, useState } from "react";

// Runs only inside the Android app (WebView user agent "CallLeadApp/1.0.<build>").
// Compares the installed build with /downloads/version.json and shows an update prompt.
// If the installed build is below minVersionCode the prompt cannot be dismissed.
function installedBuild() {
  if (typeof navigator === "undefined") return null;
  const m = /(?:CallLeadApp|S2CApp)\/([\d.]+)/i.exec(navigator.userAgent || "");
  if (!m) return null;
  const n = Number(m[1].split(".").pop());
  return Number.isFinite(n) ? n : null;
}

export default function AppUpdateBanner() {
  const [info, setInfo] = useState(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const mine = installedBuild();
    if (mine == null) return;
    let off = false;
    const get = (f) =>
      fetch(`/downloads/${f}?t=${Date.now()}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    Promise.all([get("version.json"), get("min-version.json")])
      .then(([v, m]) => {
        if (off || !v || !Number.isFinite(Number(v.versionCode))) return;
        const latest = Number(v.versionCode);
        const min = Number((m && m.minVersionCode) || v.minVersionCode || 0);
        if (mine < latest) setInfo({ mine, latest, name: v.versionName, force: mine < min });
      })
      .catch(() => {});
    return () => { off = true; };
  }, []);

  if (!info || (hidden && !info.force)) return null;
  return (
    <div
      role="alert"
      style={{
        margin: "8px 0", padding: "10px 14px", borderRadius: 10, fontSize: 13, fontWeight: 600,
        background: info.force ? "#fef2f2" : "#eff6ff",
        border: `1px solid ${info.force ? "#fecaca" : "#bfdbfe"}`,
        color: info.force ? "#991b1b" : "#1e3a8a",
        display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap",
      }}
    >
      <span style={{ flex: 1, minWidth: 180 }}>
        {info.force ? "Please update the app to continue." : "A new app version is available."}
        {info.name ? ` (latest ${info.name})` : ""}
        <span style={{ display: "block", fontWeight: 400, fontSize: 12, marginTop: 2, opacity: 0.85 }}>
          If Android says "package conflicts with existing package", uninstall the app once and install again.
          After that, updates install over the top.
        </span>
      </span>
      <a href="/downloads/calllead.apk" download
         style={{ background: "#2563eb", color: "#fff", padding: "6px 12px", borderRadius: 8, textDecoration: "none" }}>
        Update now
      </a>
      {!info.force && (
        <button type="button" onClick={() => setHidden(true)}
          style={{ background: "transparent", border: "1px solid #94a3b8", borderRadius: 8, padding: "6px 10px", cursor: "pointer" }}>
          Later
        </button>
      )}
    </div>
  );
}
