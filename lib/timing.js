// Times a route handler: Server-Timing header, one JSON log line, and a rolling p95 per server instance.
// The response body and status are never changed.
import { after } from "next/server";
import { log } from "@/lib/log";
import { exportSpan, tracingOn } from "@/lib/trace";

const WINDOW = 200;
const EVERY = 50;
const samples = new Map();

export function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

function record(route, ms) {
  const s = samples.get(route) || { list: [], count: 0 };
  s.list.push(ms);
  if (s.list.length > WINDOW) s.list.shift();
  s.count += 1;
  samples.set(route, s);
  if (s.count % EVERY === 0) log.info("latency_p95", { route, sample_size: s.list.length, p95_ms: percentile(s.list, 95) });
}

function trace(span) {
  if (!tracingOn()) return;
  try {
    after(() => exportSpan(span));
  } catch {
    void exportSpan(span);
  }
}

export function withTiming(route, handler) {
  return async function timedHandler(req, context) {
    const startMs = Date.now();
    const t0 = performance.now();
    const method = req?.method || "GET";
    const done = (status, extra) => {
      const ms = Math.round((performance.now() - t0) * 10) / 10;
      const fields = { route, method, status, ms, request_id: req?.headers?.get("x-vercel-id") || undefined, ...extra };
      (status >= 500 ? log.error : log.info)("request", fields);
      record(`${method} ${route}`, ms);
      trace({ name: route, startMs, endMs: startMs + ms, method, status });
      return ms;
    };
    let res;
    try {
      res = await handler(req, context);
    } catch (error) {
      done(500, { error });
      throw error;
    }
    const ms = done(res?.status ?? 200);
    try {
      res.headers.append("Server-Timing", `app;dur=${ms}`);
    } catch {
      /* immutable headers: the log line still has the timing */
    }
    return res;
  };
}
