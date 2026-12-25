# AI context: CallLead CRM
Snapshot 25 Dec 2026, from static code reading (no build, tests or live DB checks). If code disagrees, code wins.
Read this first, then ask only for files listed in §6.

## Working rules (from `docs/DOCUMENTATION.md` "Agent rules")
- One stage per message, then wait for "next". Be concise. No unrelated edits.
- No new dependencies, UI/state libraries or ORMs without approval. Don't change API payload shapes.
- Return complete changed files (unless a diff is asked for) plus a manual test list.
- Search all imports before deleting a file; list it and wait for confirmation.

## 1. Stack
| Area | Detail |
|---|---|
| Web | Next.js 16.5.3 App Router, React 18.3.1, plain JS, `@/` alias, `app/globals.css` |
| DB/Auth | Supabase (Postgres, Auth, Storage, RLS), supabase-js 2.x, no ORM |
| Hosting | Vercel, `bom1`; 2 daily crons in `vercel.json` |
| Mobile | Kotlin Android WebView (min 26, target 35), call-log sync, FCM push |
| Integrations | Brevo (email), Firebase FCM, Cloudflare Turnstile, telephony webhooks, wa.me |
| CI | GitHub Actions: APK build, encrypted DB backup, restore, keepalive |

## 2. Module map
| Path | Role |
|---|---|
| `app/portal/page.js` | CRM shell: login, session, tabs, data loading (~2.6k lines; don't grow) |
| `app/(site)/` | Public marketing site |
| `app/signup/`, `app/reset-password/`, `app/embed/chat/` | Trial signup, password reset, iframe chat |
| `app/api/**/route.js` | All server APIs |
| `app/components/campaign/` | Campaign members, prospects, pending-call queue, settings |
| `app/components/prospects/` | Lead browse, call workspace, edit |
| `app/components/dialer-modules/` | Dialer card, queue, message composers |
| `app/components/account-setup/`, `reports/` | Tenant/platform settings; reports and exports |
| `lib/` | Shared logic (roles, scope, channels, phone, chat, billing) |
| `supabase/migrations/` | Manual SQL, run in Supabase before deploying code |
| `android-app/` | Android wrapper and native sync |
| `public/calllead-chat.js`, `public/downloads/` | Embeddable widget; APK and version JSON |

## 3. Critical entrypoints
| Concern | Files |
|---|---|
| Middleware | `proxy.js`: HTTPS, dotfile block, API Origin check, body size caps |
| Headers/CSP | `next.config.js` |
| Server auth | `lib/supabaseServer.js` (`getCallerProfile`, service client, 20 s caller cache) |
| Mobile auth | `lib/mobileAuth.js` (hashed `s2cd_` device token or JWT, 60 s cache) |
| Account blocks | `lib/accountSecurity.server.js`, `app/api/auth/{login,session,password,unlock}` |
| Roles/scope | `lib/{accessControl,hierarchy,leadScope,templateAccess,chatAuth.server}.js` |
| DB clients | `lib/supabaseClient.js` (browser), `lib/supabaseConfig.js` (env only) |
| Schema | `supabase/schema_full.sql` + newer files in `supabase/migrations/` |
| Rate limit | `lib/rateLimit.js` (table `chat_rate_events`, memory fallback) |
| Inbound machine APIs | `api/webhook`, `api/calls/webhook`, `api/campaigns/[id]/ingest`, `api/cron/*` |

Env names (values never in repo): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `BREVO_*`, `FIREBASE_*`,
`CRON_SECRET`, `WEBHOOK_SECRET`, `CALLLEAD_WEBHOOK_SECRET`, `CAMPAIGN_INGEST_SECRET`.

## 4. Invariants (must not break)
**Device-aware actions** (`lib/{deviceHandoff,openChannel,commChannelHelper}.js`; detection in `channelCore.js`)
| Action | Phone / Android app | Laptop, agent's phone online | Laptop, phone offline |
|---|---|---|---|
| Call | `tel:` at once, no dialog | Alert to phone | Laptop `tel:` |
| SMS | `sms:` app | Alert to phone (the server is tried even if flag is offline) | On failure, `sms:` + copy text |
| WhatsApp | `wa.me` | Choose laptop or phone | WhatsApp web link in new tab |
| Email | `mailto:` | Choose laptop or phone | Gmail compose |

- Failed phone alerts fall back to the laptop with a toast.
- Indian numbers get `91` for wa.me (`lib/phoneIndia.js`); foreign numbers stay unchanged.
- WebView handles `tel:` natively and opens `wa.me`/`sms:`/`mailto:` externally (`MainActivity.kt`).
- `ContactActions.jsx` is the shared Call/WhatsApp/SMS/Email UI for Dialer, Pending Calls, Prospects.

**Data and access**
- Server decides access. Never trust client `tenant_id`, `role`, `user_id`.
- Every service-key query filters by tenant (service key bypasses RLS).
- Browser reads some tables directly (e.g. `leads` in `IncomingCallBanner.jsx`): keep RLS read policies.
- Browser roles cannot write core tables; writes go through `/api`.
- One web + one mobile session per calling user; forced password change and consent gates stay.
- `/embed/*` stays frameable by any site; public chat, webhooks, ingest, cron stay cross-origin.
- Android/server calls send no `Origin`; `proxy.js` must keep allowing that.
- Side effects (push, email, activity log) never fail the main action.
- New migrations must sort after `20261231_01` and be idempotent.

## 5. Security and performance baseline
> The "32+5 checklist" was not in the repo or supplied. Items below come from code only and are **not** mapped to its numbering.

**In place**
- CSP, HSTS, nosniff, frame protection, `no-store` on APIs, hidden framework header.
- Origin check and body caps (declared `content-length` only).
- Bearer auth; templates and chat use shared guard helpers.
- Rate limits on login, signup, public chat send/start, coupons, proof upload, consent; contact form is memory-only.
- Constant-time compare on webhooks and ingest; per-campaign HMAC ingest keys.
- RLS lockdown and write revokes exist as SQL; `leads` read scope via `can_see_lead()`.
- Android: HTTPS only, system CAs, SMS permissions removed. `npm audit` (prod): 0 known on 25 Dec 2026.

**Gaps (priority order)**
| P | Gap | Where / check |
|---|---|---|
| 1 | `hide_phone_numbers` not enforced by `/api/leads` or direct `leads` reads; UI masking only there | `api/leads/route.js` |
| 1 | RLS lockdown: docs say it was run; SQL file defaults to dry run, so confirm live | run `supabase/check_lockdown.sql` |
| 1 | Both call webhooks use global secrets: `/api/webhook` updates by `external_call_id` with no tenant filter; `calls/webhook` takes `tenant_id` from body | webhook routes |
| 2 | Shared ingest secret still accepted unless `CAMPAIGN_INGEST_ALLOW_SHARED=false` | Vercel env |
| 2 | Raw DB/auth error messages returned | `auth/password`, `coupons/validate` |
| 2 | `download_data` mostly client-side (`lib/downloadGuard.js`); server check seen in `reports/agents` | export paths |
| 2 | CSP allows inline scripts (no nonces) | `next.config.js` |
| 2 | `SECURITY.md` is still the GitHub template | root |
| 3 | No tests; `npm run lint` uses `next lint`, removed in Next 16 | `package.json` |

**Performance**
- Good: cached service client, caller cache, paging helpers, batch caps.
- Risks: many `select("*")` (~117 in `app/api` + `lib`); reports load all rows (`fetchAllRows`); large client files (`portal/page.js`, `ReportsSection.jsx`, `CampaignProspectsTab.jsx`); polling every 4–30 s in several places.
- Not measured: bundle size, query plans, Core Web Vitals.

**Repo hygiene**
- Do not edit stale copies: root `components/`, `globals.css`, `theme.css`, `tokens.css`, `inline.css`, `*.patch`. Live CSS is in `app/`.
- Full detail: `docs/DOCUMENTATION.md` (refreshed 25 Dec 2026). Older plan sections there are historical.
- Large binaries committed (APK, tour video). `google-services.json` is committed: check its key restrictions.

## 6. Request-on-demand index
| Area | Ask for |
|---|---|
| Login/session | `app/api/auth/{login,session,password,unlock}/route.js`, `lib/{supabaseServer,accountSecurity.server,sessionIdle}.js` |
| Call/WhatsApp/SMS | `lib/{deviceHandoff,openChannel,commChannelHelper,channelCore,phoneIndia}.js`, `app/components/{ContactActions,ChannelHandoffHost,MobileActionInbox}.jsx`, `app/api/device-actions/route.js` |
| Leads/phone masking | `app/api/leads/route.js`, `lib/{leadScope,hierarchy,crmPhone}.js`, `app/components/prospects/*` |
| Import | `app/api/leads/upload/route.js`, `app/api/campaigns/[id]/{ingest,ingest-key,import-logs}/route.js` |
| Campaigns | `app/api/{projects,call-config,campaign-statuses}/route.js`, `app/components/campaign/*` |
| Dialer/follow-ups | `app/components/{DialerSection,FollowUpsSection}.jsx`, `app/components/dialer-modules/*`, `app/api/calls/route.js` |
| Reports/export | `app/api/{reports,reports/agents,calls/export}/route.js`, `app/components/reports/*`, `lib/{agentReport,downloadGuard}.js` |
| Users/tenants | `app/api/{tenant/users,admin/tenants,admin/tenants/users}/route.js`, `lib/accessControl.js` |
| Billing/KYC | `app/api/{transactions,kyc,coupons,billing/records}/route.js`, `lib/{billingRecords,pricing,coupons}.js` |
| Chat | `app/api/chat/**/route.js`, `lib/chat*.js`, `public/calllead-chat.js` |
| RLS/schema | `supabase/schema_full.sql`, `supabase/migrations/2026122{2,4}_*.sql` |
| Android | `android-app/app/src/main/java/com/calllead/crm/*.kt`, `AndroidManifest.xml`, `app/build.gradle.kts` |
| Headers/deploy | `proxy.js`, `next.config.js`, `vercel.json`, `.github/workflows/*.yml` |

## Save and verify (run from repo root; adjust the download path)
```bash
mkdir -p docs && cp ~/Downloads/ai-context.md docs/ai-context.md
git add docs/ai-context.md && git commit -m "docs: add AI context memory"
git ls-files --error-unmatch docs/ai-context.md && wc -l docs/ai-context.md
```
