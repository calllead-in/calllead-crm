// Recovers from "Loading chunk NNNN failed" which happens when a tab still runs an OLD deploy
// after a new one went live. We reload the page once (guarded so it can never loop).
const KEY = "s2c_chunk_reload_at";

export function isChunkLoadError(err) {
  const msg = String(err?.message || err || "");
  return (
    err?.name === "ChunkLoadError" ||
    /Loading (CSS )?chunk [\w-]+ failed/i.test(msg) ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg)
  );
}

// Returns true if a reload was started. Allows one reload per 60 seconds.
export function reloadOnceForChunkError() {
  if (typeof window === "undefined") return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 60000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* storage blocked: still try once */
  }
  window.location.reload();
  return true;
}

// Also catch chunk errors that happen outside React rendering (e.g. in event handlers).
export function installChunkErrorListener() {
  if (typeof window === "undefined" || window.__s2cChunkListener) return;
  window.__s2cChunkListener = true;
  window.addEventListener("error", (e) => {
    if (isChunkLoadError(e?.error || e?.message)) reloadOnceForChunkError();
  });
  window.addEventListener("unhandledrejection", (e) => {
    if (isChunkLoadError(e?.reason)) reloadOnceForChunkError();
  });
}
