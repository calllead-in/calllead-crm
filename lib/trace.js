// Minimal OpenTelemetry export (OTLP/HTTP JSON): one server span per timed request, no SDK package.
// Off unless OTEL_EXPORTER_OTLP_ENDPOINT or OTEL_EXPORTER_OTLP_TRACES_ENDPOINT is set.
const endpoint = () => {
  const full = process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT;
  const base = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  const url = full || (base ? `${base.replace(/\/+$/, "")}/v1/traces` : "");
  return url.startsWith("https://") ? url : "";
};

export const tracingOn = () => Boolean(endpoint());

const hex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");

// "name=value,name2=value2", values URL-encoded (the OpenTelemetry convention).
function extraHeaders() {
  const out = {};
  for (const pair of String(process.env.OTEL_EXPORTER_OTLP_HEADERS || "").split(",")) {
    const at = pair.indexOf("=");
    if (at < 1) continue;
    const raw = pair.slice(at + 1).trim();
    try {
      out[pair.slice(0, at).trim()] = decodeURIComponent(raw);
    } catch {
      out[pair.slice(0, at).trim()] = raw;
    }
  }
  return out;
}

const attr = (key, v) => ({ key, value: typeof v === "number" ? { intValue: String(v) } : { stringValue: String(v) } });

export async function exportSpan({ name, startMs, endMs, method, status }) {
  const url = endpoint();
  if (!url) return;
  const nano = (ms) => `${Math.round(ms)}000000`;
  const span = {
    traceId: hex(16),
    spanId: hex(8),
    name: `${method} ${name}`,
    kind: 2,
    startTimeUnixNano: nano(startMs),
    endTimeUnixNano: nano(endMs),
    attributes: [attr("http.request.method", method), attr("http.route", name), attr("http.response.status_code", status)],
    status: status >= 500 ? { code: 2 } : {},
  };
  try {
    await fetch(url, {
      method: "POST",
      headers: { ...extraHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        resourceSpans: [{
          resource: { attributes: [attr("service.name", process.env.OTEL_SERVICE_NAME || "calllead")] },
          scopeSpans: [{ scope: { name: "calllead" }, spans: [span] }],
        }],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    /* tracing is best effort */
  }
}
