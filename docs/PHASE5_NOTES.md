# Combined package: phases 1–5

## Apply
1. Copy these files over the repo, same paths. Nothing needs deleting.
2. Run `supabase/migrations/20270101_01_idempotency.sql` in the SQL Editor.
3. Run `supabase/tools/check_lockdown.sql`: first two queries empty, third `false`.
4. `npm test`
5. `npm ci && npm run build`

Signed webhooks: `WEBHOOK_SIGNING.md`. Idempotency and tenant keys: `PHASE2_NOTES.md`. Redis: `PHASE3_NOTES.md`.

## Phase 5
| Step | What | Turned on by |
|---|---|---|
| 5A | Tests, CI, `ROLLBACK.md` | on |
| 5B | JSON logs, `Server-Timing`, p95 for leads, calls, call export, reports, agent reports and both webhooks | on |
| 5C | Retries and circuit breaker inside `safeFetch` (Brevo, FCM, Google) | on |
| 5D | Request spans over OTLP/HTTP, unhandled-error hook | `OTEL_EXPORTER_OTLP_ENDPOINT` (optional `OTEL_EXPORTER_OTLP_HEADERS`, `OTEL_SERVICE_NAME`) |
| 5E | Report emails through QStash | `QSTASH_TOKEN` + `NEXT_PUBLIC_APP_URL` (optional `QSTASH_URL`) |

## Logs
Search Vercel logs for `"event":"request"` (`ms`, `status`, `route`) and `"event":"latency_p95"`.
The p95 is per server instance over its last 200 requests, written every 50; a route with little traffic may never print one.

## Limits
- Traces are one span per timed request. No database or outbound child spans.
- Breaker and p95 state are per server instance.
- Older `console.error` lines in routes are unchanged and are not scrubbed.

## Manual test
1. Any role: open Prospects; the `/api/leads` response has a `Server-Timing` header and Vercel logs show a `request` line with no phone number.
2. Agent: save a call; it appears once in history.
3. Super admin: `/system-check`, send test email; it arrives once.
4. If QStash is on: call the report cron with `CRON_SECRET`; a due schedule shows `queued`, and one email arrives.
