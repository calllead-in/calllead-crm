# ARCHITECTURE — S2C Telecalling CRM

> Describes how the product **is built today** and the rules for extending it. Source: repo code, `PROJECT_GUIDE.md`, `vercel.json`, `supabase/schema.sql`.
> **[DECISION]** marks items needing your approval. **[ASSUMPTION]** marks inferred items.

## 1. Tech stack and reasoning

| Layer | Choice | Why |
|---|---|---|
| Web app + API | **Next.js 14** (App Router, JavaScript, React 18.3) | One codebase for website, portal and API routes; simple Vercel deploy |
| Database + Auth + Storage | **Supabase** (Postgres, Auth, Storage, RLS) | Managed Postgres with row-level security for multi-tenancy |
| Hosting | **Vercel**, region `bom1` (Mumbai) | Low latency for Indian users; zero-ops |
| Android app | **Kotlin WebView shell** + Firebase Cloud Messaging | Phone-side calling, call-log sync and push, reusing the same portal UI |
| Email | **Brevo** API | Transactional email |
| Telephony | Webhooks from SmartCall / Simple2Call | Call events in; no telephony code in-app |
| CI | GitHub Actions (`android-apk.yml`) | APK builds on tag `android-v*` |
| Libraries | `@supabase/supabase-js`, `qrcode` only | Keep dependencies minimal |

No TypeScript, no state library, no UI library, no ORM. **[DECISION]** keep JavaScript, or plan a gradual JSDoc/TypeScript move later.

## 2. High-level architecture

```
Browser / Android WebView
        │
        ▼
 app/portal/page.js  (login, session, tabs, data loading)
        │  components in app/components/*
        ▼
 app/api/*/route.js  (Next.js route handlers, server-only)
        │  lib/supabaseServer.js (verify caller, service client)
        ▼
 Supabase Postgres (RLS)  ·  Supabase Storage  ·  Brevo  ·  Firebase FCM

Telephony ──webhook──► /api/calls/webhook, /api/webhook
Android app ──device token──► /api/mobile/*
Website visitor ──public key──► /api/chat/public/*
Vercel cron ──► /api/cron/license-expiry-reminders
```

## 3. Frontend architecture

- `app/portal/page.js` (~2,700 lines) is the portal shell: login, session, tabs, top-level data loading. **Do not grow it further.** New logic goes into components or `lib/`.
- Screens live in `app/components/`, grouped by area: `campaign/`, `prospects/`, `dialer-modules/`, `reports/`, `account-setup/`, `billing/`, `whatsapp/`, `help/`.
- Styles: one portal stylesheet `app/globals.css`; website styles in `app/(site)/site.css` (see `DESIGN.md`).
- Components fetch from `/api/*` (or use the browser Supabase client only where RLS is sufficient). **[ASSUMPTION]**
- Heavy modals are lazy-loaded; long lists memoised.

## 4. Backend architecture

- Route handlers in `app/api/**/route.js`, one folder per resource, exporting `GET/POST/PATCH/PUT/DELETE`.
- Every protected route: read the bearer token → verify with Supabase → load profile (role, tenant, permissions) → authorise → query with the **service client** scoped by `tenant_id`.
- `lib/supabaseServer.js` caches caller lookups for 20 s per token. Trade-off: a role change or deactivation can take up to 20 s to apply.
- Business rules live in `lib/` (see §5), not in components.

## 5. Shared logic (`lib/`)

| Group | Files |
|---|---|
| Supabase | `supabaseClient.js` (browser), `supabaseServer.js` (server), `supabaseConfig.js` |
| Access control | `accessControl.js`, `hierarchy.js`, `leadScope.js`, `templateAccess.js` |
| Mobile | `mobileAuth.js`, `deviceHandoff.js`, `fcmPush.js`, `androidCallSync.js`, `incomingCallContext.js` |
| Channels | `channelCore.js`, `commChannelHelper.js`, `openChannel.js`, `logChannelSend.js` |
| Calls | `callClassification.js`, `callOutcome.js`, `useCallTimer.js`, `dispositionConfig.js` |
| Leads | `ingestHelpers.js`, `leadOrigin.js`, `prospectHelpers.js`, `fetchAllRows.js`, `leadSampleHelpers.js` |
| Billing | `billingRecords.js` and related |
| Session | `sessionIdle.js`, `activityTracker.js` |

## 6. Data flow examples

1. **Agent saves a call:** Active call card → `POST /api/calls` → server checks role + lead scope → inserts `calls`/`call_logs`, optional `follow_ups` → returns saved row → UI shows toast and loads next lead.
2. **Laptop → phone call:** Web `POST /api/device-actions` (status `pending`) → FCM push → Android `GET /api/mobile/device-actions` → dials → `POST /api/mobile/call-sync` → server writes call log.
3. **Payment:** Tenant `POST /api/transactions` (+ coupon validate) → `POST /api/transactions/proof` → billing staff `PATCH /api/transactions` (approve) → license period created. Rejection calls `release_coupon`.
4. **Chat widget:** Script tag → `/api/chat/public/*` with tenant public key → service-key writes; visitor token stored only as SHA-256 hash.

## 7. Folder structure (current)

```
app/
  (site)/          public website
  api/             route handlers
  components/      portal screens
  portal/          portal entry
  signup/, reset-password/, system-check/, embed/chat/
lib/               shared logic
supabase/          schema.sql, config.toml
android-app/       Kotlin app
public/            s2c-chat.js, downloads/
doc/               setup and test guides
docs/              (new) PRD, DESIGN, ARCHITECTURE, DATABASE, API, prompts
.github/workflows/ android-apk.yml
```

**Cleanup [DECISION]:** root-level duplicates `globals.css`, `TransactionSection.jsx`, `chatFaq.js`, `chatPublic.server.js`, and `globals_reminder_append.css` look like stray copies. Compare with `app/` and `lib/` copies, then delete.

## 8. Authentication and authorization

- **Web:** Supabase Auth (email + password); JWT sent as bearer token to `/api/*`.
- **Sessions:** `user_sessions` enforces one web + one mobile session per calling user; `/api/auth/check-seat` validates seats; inactivity auto-logout per tenant.
- **Mobile:** device token (hashed in `mobile_devices.token_hash`), verified by `lib/mobileAuth.js`.
- **Roles:** `super_admin`, `tenant_admin`/`admin`, `supervisor`, `team_leader`/`team_lead`, `agent`, plus global staff (`billing`, `billing_admin`, `noc`, `support`, `knock`, `provisioning`) with granular permissions.
- **Rule:** the server is the only authority. UI hiding is cosmetic.
- **Tenant isolation:** `tenant_id` on every table + RLS using `current_user_role()` and `current_user_tenant_id()`. API routes using the service key **must** add the tenant filter manually because service keys bypass RLS.

## 9. External services

| Service | Used in | Secrets |
|---|---|---|
| Supabase | everywhere | `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` (server only) |
| Brevo | signup email, expiry reminders | `BREVO_API_KEY` |
| Firebase FCM | `lib/fcmPush.js` | `FIREBASE_SERVICE_ACCOUNT_BASE64` or `_JSON`, `FIREBASE_PROJECT_ID` |
| Telephony webhooks | `/api/calls/webhook`, `/api/webhook` | `SMARTCALL_WEBHOOK_SECRET`, `WEBHOOK_SECRET` |
| Vercel Cron | expiry reminders | `CRON_SECRET` |

## 10. AI architecture

None. Chat uses keyword FAQ matching (`chatFaq.js`). Out of scope for MVP.

## 11. Environment configuration

Full list in `API.md` §9. Rules:
- Server-only secrets never use the `NEXT_PUBLIC_` prefix.
- Local: `.env.local` (git-ignored). Production: Vercel project settings.
- `supabaseConfig.js` contains a **publishable** key and project URL as fallback defaults. That is acceptable (public by design), but **[DECISION]** move them to env-only so a project change needs no code change.

## 12. Error handling

- API routes return JSON `{ error: "message" }` with the right HTTP status; never raw DB errors or stack traces.
- UI shows plain messages with retry; keeps entered data.
- Fire-and-forget side effects (push, email, activity log) must not fail the main action; log the failure.
- `/system-check` shows missing env vars and connectivity.

## 13. Security boundaries

1. **Browser** — untrusted. Holds only the publishable key and the user's JWT.
2. **API routes** — trusted; verify caller, enforce role/permission/tenant.
3. **Service key** — server only, never logged, never sent to the client.
4. **Webhooks / ingest / cron** — shared-secret protected; compare in constant time **[ASSUMPTION: verify]**.
5. **Public chat routes** — public key + allowed domains + DB-counted rate limits.
6. **Android** — device token, hashed server-side; signing keystore never in git.

## 14. Testing and deployment

- **Today:** no automated tests exist in the repo. Manual guides: `doc/SYSTEM_TEST_GUIDE.md`, `doc/TESTING_AND_PLAY_STORE.md`.
- **MVP target:** add API tests for tenant isolation, permissions, payments/coupons and webhooks; a smoke e2e for login → call → disposition. **[DECISION]** choose a runner (Vitest/Jest + Playwright suggested).
- **Deploy:** push to `main` → Vercel build (`npm run build`) → production. Database changes are run manually in the Supabase SQL editor from versioned SQL files. **[DECISION]** adopt `supabase/migrations/` for all changes.
- **Android:** tag `android-vX` → GitHub Action builds a signed APK.

## 15. MVP vs future scale

| Now (MVP) | Later |
|---|---|
| Single region, single Supabase project | Read replicas, separate staging project |
| Manual payment approval | Payment gateway (schema already has `gateway*` columns) |
| In-process caching | Redis/edge cache |
| Keyword chat | AI answers |
| Manual SQL migrations | Migration pipeline in CI |

## 16. Rules for extending

- Add features by adding a route + component + `lib/` helper. Do not rewrite existing flows.
- Keep `portal/page.js` from growing.
- No new dependency without approval.
- Every new table: `tenant_id`, RLS enabled, policies, index for its main query.
