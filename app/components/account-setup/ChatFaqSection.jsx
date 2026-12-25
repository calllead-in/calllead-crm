"use client";

import Skeleton from "@/app/components/Skeleton";
import { useCallback, useEffect, useMemo, useState } from "react";
import { safeJsonFetch } from "@/lib/crmHelpers";
import { FAQ_LIMITS, SAMPLE_FAQ_CSV, faqsToCsv, matchFaq, parseFaqCsv } from "@/lib/chatFaq";
import { confirmDialog } from "@/lib/confirmDialog";

const EMPTY = { question: "", answer: "", keywords: "" };

// Company admin: the question / answer list the chat bot uses. Add one by one or upload a CSV file.
export default function ChatFaqSection({ session, tenantId = "", onNotify }) {
  const token = session?.access_token || "";
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [editId, setEditId] = useState("");
  const [edit, setEdit] = useState(EMPTY);
  const [search, setSearch] = useState("");
  const [upload, setUpload] = useState(null); // { name, items }
  const [mode, setMode] = useState("add");
  const [probe, setProbe] = useState("");

  const call = useCallback(
    (method, { body, query = "" } = {}) => {
      const qs = [tenantId ? `tenant_id=${tenantId}` : "", query].filter(Boolean).join("&");
      return safeJsonFetch(`/api/chat/faqs${qs ? `?${qs}` : ""}`, {
        method,
        cache: "no-store",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        ...(body ? { body: JSON.stringify({ ...(tenantId ? { tenant_id: tenantId } : {}), ...body }) } : {}),
      });
    },
    [token, tenantId]
  );

  useEffect(() => {
    if (!token) return;
    let off = false;
    (async () => {
      const res = await call("GET");
      if (off) return;
      if (res.ok) setFaqs(res.data?.faqs || []);
      else setError(res.data?.error || "Could not load FAQs.");
      setLoading(false);
    })();
    return () => {
      off = true;
    };
  }, [token, call]);

  async function run(method, opts, okMsg, after) {
    setBusy(true);
    setError("");
    const res = await call(method, opts);
    setBusy(false);
    if (!res.ok) {
      const msg = res.data?.error || "Request failed.";
      setError(msg);
      onNotify?.(msg);
      return false;
    }
    if (res.data?.faqs) setFaqs(res.data.faqs);
    if (okMsg) onNotify?.(typeof okMsg === "function" ? okMsg(res.data) : okMsg);
    after?.(res.data);
    return true;
  }

  const addOne = (e) => {
    e.preventDefault();
    run("POST", { body: form }, "FAQ added.", () => setForm(EMPTY));
  };
  const saveEdit = () => run("PATCH", { body: { id: editId, ...edit } }, "FAQ updated.", () => setEditId(""));
  const toggle = (f) => run("PATCH", { body: { id: f.id, is_active: !f.is_active } });
  const remove = async (f) => {
    if (!(await confirmDialog("Delete this FAQ?"))) return;
    run("DELETE", { query: `id=${f.id}` }, "FAQ deleted.");
  };

  async function pickFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    const parsed = parseFaqCsv(await file.text());
    if (parsed.error) {
      setUpload(null);
      setError(parsed.error);
      return;
    }
    setUpload({ name: file.name, items: parsed.items });
  }

  const doImport = () =>
    run(
      "POST",
      { body: { items: upload.items, mode } },
      (d) => `${d.added} FAQ(s) imported${d.skipped ? `, ${d.skipped} duplicate(s) skipped` : ""}.`,
      () => setUpload(null)
    );

  function saveCsv(text, name) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? faqs.filter((f) => `${f.question} ${f.answer} ${f.keywords || ""}`.toLowerCase().includes(q)) : faqs;
  }, [faqs, search]);

  const result = useMemo(() => (probe.trim() ? matchFaq(probe, faqs) : null), [probe, faqs]);

  if (loading) return <Skeleton className="s8-card-17" label="Loading FAQs…" />;

  return (
    <div className="s8-card-17 ix-58">
      <h3 className="s8-heading-8">Chat FAQs ({faqs.length}/{FAQ_LIMITS.perTenant})</h3>
      <p className="s8-text">
        The bot answers visitors from this list. Add keywords for other words people may use (for example “price” → cost, rate, charges).
        If nothing matches, the bot suggests close questions and offers “Talk to agent”.
      </p>
      {error && <div className="s8-text-36">{error}</div>}

      <form className="cp-form" onSubmit={addOne} autoComplete="off">
        <label className="cp-field cp-wide">
          Question
          <input className="s8-control-22" value={form.question} maxLength={FAQ_LIMITS.question} disabled={busy} required
            placeholder="e.g. Is the mobile app required?" onChange={(e) => setForm({ ...form, question: e.target.value })} />
        </label>
        <label className="cp-field cp-wide">
          Answer
          <textarea className="s8-control-22" rows={3} value={form.answer} maxLength={FAQ_LIMITS.answer} disabled={busy} required
            onChange={(e) => setForm({ ...form, answer: e.target.value })} />
        </label>
        <label className="cp-field cp-wide">
          Extra keywords (optional, separated by spaces)
          <input className="s8-control-22" value={form.keywords} maxLength={FAQ_LIMITS.keywords} disabled={busy}
            placeholder="android apk install" onChange={(e) => setForm({ ...form, keywords: e.target.value })} />
        </label>
        <div className="cp-wide ix-59">
          <button type="submit" disabled={busy} className="s8-btn-35">Add FAQ</button>
          <label className="rpt-btn-white ix-60">
            Upload CSV file
            <input type="file" accept=".csv,text/csv" onChange={pickFile} className="ix-61" />
          </label>
          <button type="button" className="rpt-btn-white" onClick={() => saveCsv(SAMPLE_FAQ_CSV, "chat_faq_sample.csv")}>Download sample file</button>
          <button type="button" className="rpt-btn-white" disabled={!faqs.length} onClick={() => saveCsv(faqsToCsv(faqs), "chat_faqs.csv")}>
            Download my FAQs
          </button>
          <button type="button" className="rpt-btn-white" disabled={busy}
            onClick={() => run("POST", { body: { starter: true } }, (d) => `${d?.added || 0} starter FAQ(s) added.`)}>
            Add starter FAQs
          </button>
        </div>
      </form>

      {upload && (
        <div className="ix-62">
          <strong>{upload.name}</strong>: {upload.items.length} FAQ(s) found.
          <div className="ix-63">
            <label><input type="radio" checked={mode === "add"} onChange={() => setMode("add")} /> Add to my existing FAQs (duplicates skipped)</label>
            <label><input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} /> Replace all existing FAQs</label>
          </div>
          <button type="button" className="s8-btn-35" disabled={busy} onClick={doImport}>{busy ? "Importing…" : "Import"}</button>{" "}
          <button type="button" className="rpt-btn-white" onClick={() => setUpload(null)}>Cancel</button>
        </div>
      )}

      <div className="ix-64">
        <strong>Test the bot</strong>
        <input aria-label="Type a visitor question…" className="s8-control-22 ix-65" value={probe} placeholder="Type a visitor question…" onChange={(e) => setProbe(e.target.value)} />
        {result && (
          <div className="s8-text ix-66">
            {result.match ? (
              <>
                <strong>Bot answers:</strong> {result.match.faq.answer}
                <div className="ix-56">Matched: “{result.match.faq.question}”</div>
              </>
            ) : (
              <>
                <strong>No match.</strong> The bot would offer “Talk to agent”
                {result.suggestions.length ? ` and suggest: ${result.suggestions.map((s) => `“${s.question}”`).join(", ")}` : ""}.
              </>
            )}
          </div>
        )}
      </div>

      {faqs.length > 0 && (
        <input aria-label="Search FAQs…" className="s8-control-22 ix-25" placeholder="Search FAQs…" value={search} onChange={(e) => setSearch(e.target.value)} />
      )}

      {shown.length === 0 ? (
        <div className="s8-text">{faqs.length ? "No FAQ matches your search." : "No FAQs yet. Add your first one above or upload a file."}</div>
      ) : (
        <div className="ix-67">
          {shown.map((f) => (
            <div key={f.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 10, opacity: f.is_active ? 1 : 0.55 }}>
              {editId === f.id ? (
                <div className="ix-68">
                  <input aria-label="Question" className="s8-control-22" value={edit.question} maxLength={FAQ_LIMITS.question} onChange={(e) => setEdit({ ...edit, question: e.target.value })} />
                  <textarea aria-label="Answer" className="s8-control-22" rows={3} value={edit.answer} maxLength={FAQ_LIMITS.answer} onChange={(e) => setEdit({ ...edit, answer: e.target.value })} />
                  <input aria-label="Extra keywords" className="s8-control-22" value={edit.keywords} placeholder="Extra keywords" maxLength={FAQ_LIMITS.keywords} onChange={(e) => setEdit({ ...edit, keywords: e.target.value })} />
                  <div>
                    <button type="button" className="s8-btn-35" disabled={busy} onClick={saveEdit}>Save</button>{" "}
                    <button type="button" className="rpt-btn-white" onClick={() => setEditId("")}>Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="ix-69">{f.question}</div>
                  <div className="s8-text ix-70">{f.answer}</div>
                  {f.keywords ? <div className="ix-71">Keywords: {f.keywords}</div> : null}
                  <div className="ix-72">
                    <button type="button" className="rpt-btn-white" onClick={() => { setEditId(f.id); setEdit({ question: f.question, answer: f.answer, keywords: f.keywords || "" }); }}>Edit</button>
                    <button type="button" className="rpt-btn-white" disabled={busy} onClick={() => toggle(f)}>{f.is_active ? "Turn off" : "Turn on"}</button>
                    <button type="button" className="rpt-btn-white" disabled={busy} onClick={() => remove(f)}>Delete</button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
