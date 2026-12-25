# 37-point status (25 December 2026)

Checked by reading code, resolving every import and running unit tests. No production build, live database or browser test.

**Done** = in code. **Partly** = something is left. **Yours** = needs a dashboard.

| # | Point | Status | What is left |
|---|---|---|---|
| 1 | Cache | Partly | Redis covers rate limits and chat FAQs; company details already cached. Config and reports are not cached, to avoid stale data. |
| 2 | Search debounce | Done | |
| 3 | Lazy images | Done | Header and sign-in logos load at once on purpose. |
| 4 | WebP | Done | |
| 5 | Pagination | Partly | Opt-in only; without the parameters all rows still load. Changing the default needs screen changes. |
| 6 | N+1 queries | Partly | Campaign list, coupon offers and Android sync fixed. Others not profiled. |
| 7 | Brotli | Done | Vercel. |
| 8 | Skeletons | Done | Small inline "Loading" notes remain. |
| 9 | Double-click guards | Partly | Buttons sampled have busy states; not every button was checked. |
| 10 | Layout shift | Partly | Uploaded company logo has no fixed size. |
| 11 | Responsive | Not tested | Check at 360, 768 and 1440 px. |
| 12 | Empty states | Not tested | |
| 13 | Transitions | Not tested | Reduced motion is respected in CSS. |
| 14 | Password policy | Done / Yours | 8 to 72 characters. Set stronger rules in Supabase Auth. |
| 15 | Server-only secrets | Done / Yours | Restrict the Firebase API key. |
| 16 | Role checks | Partly | Tenant checks added; not proven for every route and role. |
| 17 | Safe filters | Done | |
| 18 | Rate limiting | Done | Machine endpoints have a per-instance flood ceiling (600 a minute per address). |
| 19 | Cookies | Not needed | No app cookies. |
| 20 | Stateless | Partly | Short per-instance caches remain. |
| 21 | Job queue | Partly | Report emails only (optional QStash). Exports stay direct. |
| 22 | Retries, breaker | Done | Brevo, Firebase, Google. |
| 23 | Idempotency | Done | Needs migration 20270101_01. |
| 24 | Serverless scale | Done | |
| 25 | Horizontal scale | Partly | Breaker and p95 counters are per instance. |
| 26 | Backup | Done / Yours | Point-in-time recovery depends on the Supabase plan. |
| 27 | JSON logs | Partly | Request and error logs are safe; some older `console.error` lines are not. |
| 28 | OpenTelemetry | Done / Yours | One span per timed request. Set the endpoint to turn on. |
| 29 | Timeouts | Done | |
| 30 | Tests | Partly | Unit tests with stand-ins, not tests against a real database. |
| 31 | Rollback | Done | `ROLLBACK.md`, CI. |
| 32 | p95 | Done / Yours | In logs; alerts need a log drain. |
| 33 | Headers, CSP | Partly | Inline scripts still allowed. |
| 34 | Webhook signing | Done / Yours | Off until the flags are set. |
| 35 | Tenant isolation | Done / Yours | Run the lockdown check. Set `CALLS_WEBHOOK_ALLOW_SHARED=false` when senders are ready. |
| 36 | SSRF | Done | |
| 37 | Error text, DB hygiene | Done | The super admin system check still shows database detail on purpose. |

## Outside the 37 points
- `hide_phone_numbers` is still not enforced by `/api/leads` or direct `leads` reads.
- `npm run lint` does not work on Next 16.
