# API — CallLead

> Source: `app/api/**/route.js`, `lib/supabaseServer.js`, `lib/mobileAuth.js`. Methods below were read from the code; **request/response shapes are summarised and must be verified per route before changing** **[ASSUMPTION]**.

## 1. Conventions

- Base path `/api`. Route handlers only (Next.js App Router). JSON in, JSON out.
- **Auth:** `Authorization: Bearer <Supabase JWT>` for web; device token for `/api/mobile/*`; shared secret for webhooks, ingest and cron; public key for `/api/chat/public/*`.
- **Authorization is server-side**: role, permission (`lib/accessControl.js`), hierarchy (`lib/hierarchy.js`, `lib/leadScope.js`) and `tenant_id` are checked in every route. Service key bypasses RLS, so tenant filters are mandatory.
- **Errors:** `{ "error": "plain message" }` with 400 (validation), 401 (not logged in), 403 (forbidden), 404, 409 (conflict/duplicate), 429 (rate limit), 500 (generic, no internals).
- **Success:** `{ "data": ... }` or the resource directly — keep each route's existing shape; do not change payloads.
- **Pagination:** reads above 1000 rows use `lib/fetchAllRows.js`; list routes accept `limit`/`offset` or page params where already supported.
- **Validation:** trim strings, normalise phones (`lib/phoneIndia.js`), reject unknown roles, cap payload sizes.

## 2. Endpoints

### Auth and profile
| Route | Methods | Purpose |
|---|---|---|
| `auth/session` | POST | Register/refresh login session (1 web + 1 mobile) |
| `auth/check-seat` | GET | Does this user have a license seat? |
| `signup` | GET, POST | Trial signup + verification email |
| `profile` | GET, PATCH | Own profile |
| `settings/inactivity` | PATCH | Auto-logout minutes |
| `settings/company` | GET, PUT | Company details |

### Tenants and users
| Route | Methods | Purpose |
|---|---|---|
| `tenant/users` | GET, POST, PATCH, DELETE | Company users |
| `admin/tenants` | GET, POST, PATCH, DELETE | Companies, seat blocks (super admin / staff) |
| `admin/tenants/users` | GET, POST, PATCH, DELETE | Users of a selected tenant |
| `admin/system-check` | GET, POST | Health and config check |
| `activity-logs` | GET | Admin activity + login history |

### Billing
| Route | Methods | Purpose |
|---|---|---|
| `transactions` | GET, POST, PATCH | List, create, approve/reject |
| `transactions/proof` | POST | Upload payment proof |
| `billing/pay-info` | GET | Payment instructions |
| `billing/records` | POST | Billing records / ZIP exports |
| `coupons` | GET, POST, PATCH, DELETE | Super admin coupon management |
| `coupons/validate` | POST | Check a coupon on payment page |
| `kyc` | GET, POST, PATCH | KYC documents and review |
| `license-expiry-reminder` | GET, POST | Manual expiry reminder |
| `cron/license-expiry-reminders` | GET | Daily cron (Vercel) |

### Campaigns and configuration
| Route | Methods | Purpose |
|---|---|---|
| `projects` | GET, POST, PATCH, DELETE | Campaigns |
| `campaigns/members` | GET, POST, DELETE | Campaign members |
| `campaigns/[id]/ingest` | POST | Lead import via API |
| `campaigns/[id]/import-logs` | GET, POST, PATCH, DELETE | Import history |
| `call-config` | GET, POST, PATCH, DELETE | Fields, forms, dispositions |
| `campaign-statuses` | GET, POST, PATCH, DELETE | Lead statuses |
| `sms-templates`, `email-templates`, `whatsapp-templates` | GET, POST, PATCH, DELETE | Templates |

### Leads and calls
| Route | Methods | Purpose |
|---|---|---|
| `leads` | GET, POST, PATCH, DELETE | Prospects |
| `leads/upload` | POST | CSV upload |
| `leads/restore` | GET, POST, DELETE | Recycle bin |
| `leads/lookup-by-phone` | GET | Find lead by phone (no caller in repo) |
| `calls` | GET, POST | Call history, save call |
| `calls/export` | GET | CSV export (needs `download_data`) |
| `calls/webhook`, `webhook` | POST (GET) | Telephony events |
| `channel-sends` | GET, POST | SMS / WhatsApp / email counts |
| `reports` | GET | Report data |

### Mobile and devices
| Route | Methods | Purpose |
|---|---|---|
| `device-actions` | GET, POST | Laptop sends action to phone |
| `mobile/device` | POST, DELETE | Link / unlink phone |
| `mobile/fcm-token` | POST | Save push token |
| `mobile/device-actions` | GET, POST | Phone collects / updates actions |
| `mobile/call-sync` | GET, POST | Upload phone call log |
| `mobile/incoming-call` | POST | Incoming call alert |
| `call-config` | GET | Call settings for phone **[ASSUMPTION]** |

### Chat
| Route | Methods | Auth |
|---|---|---|
| `chat/settings` | GET, PATCH | Tenant admin |
| `chat/faqs` | GET, POST, PATCH, DELETE | Tenant admin |
| `chat/agents`, `chat/agent/availability`, `chat/agent/ping` | GET/POST | Logged-in agent |
| `chat/public/config`, `suggest`, `status` | GET | Public key |
| `chat/public/start`, `ask` | POST | Public key |

## 3. Authentication detail

| Caller | Credential | Checked by |
|---|---|---|
| Portal user | Supabase JWT | `lib/supabaseServer.js` (caller cache 20 s) |
| Android app | Device token (hash stored) | `lib/mobileAuth.js` |
| Telephony | `CALLLEAD_WEBHOOK_SECRET` / `WEBHOOK_SECRET` | Route code |
| Lead ingest | Per-campaign `projects.ingest_token`; legacy shared `CAMPAIGN_INGEST_SECRET` while `CAMPAIGN_INGEST_ALLOW_SHARED` ≠ false | Route code |
| Cron | `CRON_SECRET` bearer | Route code |
| Chat widget | Tenant `public_key` + allowed domains | `chatPublic.server.js` |

**Decision:** set `CAMPAIGN_INGEST_ALLOW_SHARED=false` once all integrations use per-campaign tokens. **[DECISION]**

## 4. External APIs

- **Brevo** — send email. Fail gracefully; log failure; never block the main action.
- **Firebase FCM** — push to phone. Token errors (unregistered) clear the stored token.
- **Telephony** — inbound webhooks only; respond 2xx fast, process idempotently (dedupe on `external_call_id`).

## 5. Webhooks and verification

- Verify secret before reading the body; use constant-time compare. **[ASSUMPTION: verify in code]**
- Reject unknown tenant/campaign mapping.
- Deduplicate by `external_call_id` / `device_call_id`.
- Store `raw_webhook_payload` only if needed; it may include phone numbers.

## 6. Rate limiting

- Public chat routes: DB-counted limits (`chat_rate_events`), in-memory for typing suggestions.
- **Gaps [DECISION]:** login/signup, coupon validate, ingest and webhook routes have no documented limit. Add simple per-IP / per-key limits.

## 7. Failure handling

- Timeouts on every external call.
- Retries only for idempotent operations (email send is not retried automatically).
- Duplicate protection: coupon redemption and payment approval must be idempotent (`release_coupon` only affects `applied`).
- Return 502/503 style messages as plain text to the UI, not provider errors.

## 8. Data privacy

- Never log tokens, secrets, full phone numbers or KYC details.
- Exports (`calls/export`, billing ZIPs) require permission and are written to the activity log.
- Respect `hide_phone_numbers` in every response, not only in the UI.

## 9. Environment variables

| Variable | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_URL` | public/server | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `_ANON_KEY`) | public | Browser key |
| `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) | **server only** | Service key |
| `NEXT_PUBLIC_SUPABASE_JWKS_URL` / `SUPABASE_JWKS_URL` | public/server | JWT verification |
| `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL` | public | Absolute URLs |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | server | Email |
| `SENDINBLUE_API_KEY`, `SENDER_EMAIL`, `SMTP_FROM`, `SMTP_FROM_NAME` | server | Legacy email names **[DECISION: remove]** |
| `EXPIRY_REMINDER_NOTIFY_EMAIL` | server | Copy of expiry reminders |
| `CRON_SECRET` | server | Cron auth |
| `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_BASE64` / `_JSON` | server | Push |
| `CALLLEAD_WEBHOOK_SECRET` (old names `SMARTCALL_WEBHOOK_SECRET`, `SIMPLE2CALL_WEBHOOK_SECRET` still work), `WEBHOOK_SECRET`, `WEBHOOK_SIGNING_SECRET` | server | Webhooks |
| `CAMPAIGN_INGEST_SECRET`, `CAMPAIGN_INGEST_ALLOW_SHARED` | server | Lead ingest |
| `NEXT_PUBLIC_SITE_CHAT_KEY` | public | Chat key of the tenant used for chat on our own website |
| `NEXT_PUBLIC_ANDROID_VERSION`, `_ANDROID_APK_READY`, `_PLAY_STORE_URL`, `_APP_STORE_URL` | public | Download page |

Android CI: GitHub secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; variable `CRM_BASE_URL`.

## 10. Dead or legacy routes

- `auth/verify-admin` (not called), `leads/inbound-email` (returns "gone") — listed in `PROJECT_GUIDE.md`; remove after confirming. **[DECISION]**
