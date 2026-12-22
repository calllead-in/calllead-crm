// Runs before every request (Edge runtime). Keep it small and dependency-free.
//  1. HTTPS only in production.
//  2. Hidden files (/.env, /.git ...) are never served.
//  3. CSRF defence in depth: a browser that sends an Origin header with a state-changing API call
//     must be calling from our own site. (The app uses Authorization headers, not cookies, so classic CSRF
//     does not apply - this guards against future cookie use.) Server-to-server and Android calls send no Origin.
//  4. Request-size ceiling, so nobody can push huge bodies at the API.
// Next.js 16 renames this file to proxy.js (same code): npx @next/codemod@canary middleware-to-proxy .
import { NextResponse } from "next/server";
import { securityEvent } from "@/lib/securityLog";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Calls that other websites / servers legitimately make. They do their own checks inside the route
// (allowed-domain list for chat, shared secrets for webhooks and ingest, Bearer secret for cron).
const CROSS_ORIGIN_OK = [
  /^\/api\/chat\/public\//,
  /^\/api\/webhook$/,
  /^\/api\/calls\/webhook$/,
  /^\/api\/cron\//,
  /^\/api\/campaigns\/[^/]+\/ingest$/,
];

const MB = 1024 * 1024;
const MAX_BODY_DEFAULT = 12 * MB; // payment proof is 8 MB; bulk lead import is JSON
const SMALL_BODY_ROUTES = [/^\/api\/signup$/, /^\/api\/chat\/public\//, /^\/api\/coupons\/validate$/, /^\/api\/auth\//];
const MAX_BODY_SMALL = 64 * 1024;

function json(status, error) {
  return NextResponse.json({ error }, { status });
}

export function middleware(req) {
  const { pathname } = req.nextUrl;
  const isProd = process.env.NODE_ENV === "production";

  // 1. HTTPS
  const proto = req.headers.get("x-forwarded-proto");
  const host = req.headers.get("host") || "";
  if (isProd && proto === "http" && !/^(localhost|127\.0\.0\.1)/.test(host)) {
    const url = req.nextUrl.clone();
    url.protocol = "https:";
    return NextResponse.redirect(url, 308);
  }

  // 2. Hidden files and folders (allow /.well-known/)
  if (/(^|\/)\.(?!well-known(\/|$))/.test(pathname)) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (pathname.startsWith("/api/")) {
    // 3. Cross-site browser calls
    const origin = req.headers.get("origin");
    if (origin && UNSAFE_METHODS.has(req.method) && !CROSS_ORIGIN_OK.some((re) => re.test(pathname))) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        /* bad Origin header: treated as foreign */
      }
      const ownHost = req.headers.get("x-forwarded-host") || host;
      if (!originHost || originHost !== ownHost) {
        securityEvent("cross_site_api_call_blocked", { path: pathname, method: req.method, origin: String(origin).slice(0, 120) });
        return json(403, "Request blocked.");
      }
    }

    // 4. Body size (only when the browser/client declares it; chunked bodies are limited by the platform)
    if (UNSAFE_METHODS.has(req.method)) {
      const len = Number(req.headers.get("content-length") || 0);
      const limit = SMALL_BODY_ROUTES.some((re) => re.test(pathname)) ? MAX_BODY_SMALL : MAX_BODY_DEFAULT;
      if (len > limit) {
        securityEvent("oversized_request_blocked", { path: pathname, bytes: len });
        return json(413, "Request is too large.");
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  // everything except Next.js internals and static files with an extension
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
