"use client";

import { useEffect, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";

// Shrinks the picked image in the browser so only a small logo is stored.
function resizeLogo(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 320 / img.width, 120 / img.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that image.")); };
    img.src = url;
  });
}

export default function TenantSettingsTab({ session, tenantId = "", onNotify, onSaved }) {
  const token = session?.access_token || "";
  const [name, setName] = useState("");
  const [logo, setLogo] = useState("");
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return undefined;
    let off = false;
    safeJsonFetch(`/api/tenant/settings?tenant_id=${encodeURIComponent(tenantId)}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        if (off) return;
        if (res.ok) { setName(res.data.name); setLogo(res.data.logo_data); setLoaded(true); setError(""); }
        else setError(res.data?.error || "Could not load the settings.");
        setBusy(false);
      });
    return () => { off = true; };
  }, [token, tenantId]);

  async function pickLogo(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try { setLogo(await resizeLogo(file)); setError(""); } catch (err) { setError(err.message); }
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await safeJsonFetch("/api/tenant/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ tenant_id: tenantId, name, logo_data: logo }),
    });
    setBusy(false);
    if (!res.ok) { setError(res.data?.error || "Could not save."); return; }
    onNotify?.("Tenant settings saved.");
    window.dispatchEvent(new Event("tenant:changed"));
    onSaved?.();
  }

  return (
    <div className="s8-card-17">
      <h3 className="s8-heading-8">Tenant Settings</h3>
      {error && <div className="s8-text-36">{error}</div>}
      <form onSubmit={save} className="cp-form">
        <label className="cp-field cp-wide">
          Company name
          <input className="s8-control-22" value={name} maxLength={100} disabled={busy || !loaded} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="cp-field cp-wide">
          Logo (PNG, JPG or WEBP)
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy || !loaded} onChange={pickLogo} />
        </label>
        {logo && (
          <div className="cp-wide">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" decoding="async" src={logo} alt="Logo preview" style={{ maxWidth: 160, maxHeight: 60 }} />{" "}
            <button type="button" className="s8-btn-29" disabled={busy} onClick={() => setLogo("")}>Remove logo</button>
          </div>
        )}
        <div className="cp-wide">
          <button type="submit" className="s8-btn-35" disabled={busy || !loaded}>{busy ? "Please wait..." : "Save"}</button>
        </div>
      </form>
    </div>
  );
}
