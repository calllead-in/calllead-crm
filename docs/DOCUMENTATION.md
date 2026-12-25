# CallLead documentation

All project documents are in this one file. Updated 25 December 2026 (checked against code; no build or live database check). Where an older section mentions another document by file name, look for its section here.

## Contents

1. Current status
2. Agent rules
3. Project guide (files and folders)
4. Product requirements (PRD)
5. Architecture
6. Database
7. API
8. Design
9. Security
10. SEO action plan
11. Account and launch plan
12. Domain move
13. Rebrand plan
14. Android app setup
15. Testing and Play Store
16. System test guide
17. Website chat setup
18. Website chat project plan
19. Prompt: implementation planning
20. Prompt: project setup
21. Prompt: feature development
22. Prompt: database backend connection
23. Prompt: authentication authorization
24. Prompt: mcp connection
25. Prompt: external api integration
26. Prompt: testing qa
27. Prompt: debugging root cause
28. Prompt: security audit
29. Prompt: code review refactoring
30. Prompt: deployment production
31. Prompt: production monitoring
32. Prompt: final production audit

## Current status

- Website: https://www.calllead.in (Next.js 16.5, React 18.3, Supabase, Vercel, Android app).
- Security hardening is pushed to GitHub and the database lockdown SQL has been run (recorded here; confirm live with `supabase/check_lockdown.sql`).
- SEO update prepared: build error fix in `app/layout.js`, new titles and descriptions, `/compare` page. Apply it and run `npm run build`.
- Older plans below keep their original checklists. Unticked items have not been re-verified.
- Android APK: place it at `public/downloads/calllead.apk`, set `NEXT_PUBLIC_ANDROID_APK_READY=true` in Vercel and redeploy.

### Pages

`/`, `/compare`, `/contact`, `/cookies`, `/refunds`, `/download`, `/embed/chat`, `/faq`, `/features`, `/portal`, `/pricing`, `/privacy`, `/reset-password`, `/signup`, `/system-check`, `/terms`, `/use-cases`

### API routes

`/api/activity-logs`, `/api/admin/system-check`, `/api/admin/tenants`, `/api/admin/tenants/users`, `/api/auth/check-seat`, `/api/auth/login`, `/api/auth/password`, `/api/auth/session`, `/api/auth/unlock`, `/api/billing/pay-info`, `/api/billing/profile`, `/api/billing/records`, `/api/brand`, `/api/call-config`, `/api/calls`, `/api/calls/export`, `/api/calls/webhook`, `/api/campaign-statuses`, `/api/campaigns/[id]/import-logs`, `/api/campaigns/[id]/ingest`, `/api/campaigns/[id]/ingest-key`, `/api/campaigns/members`, `/api/channel-sends`, `/api/chat/agent/alerts`, `/api/chat/agent/availability`, `/api/chat/agent/conversations`, `/api/chat/agent/end`, `/api/chat/agent/messages`, `/api/chat/agent/ping`, `/api/chat/agent/send`, `/api/chat/agents`, `/api/chat/faqs`, `/api/chat/lead-history`, `/api/chat/public/ask`, `/api/chat/public/config`, `/api/chat/public/send`, `/api/chat/public/start`, `/api/chat/public/status`, `/api/chat/public/suggest`, `/api/chat/reports`, `/api/chat/settings`, `/api/consent`, `/api/contact`, `/api/coupons`, `/api/coupons/validate`, `/api/cron/license-expiry-reminders`, `/api/cron/report-emails`, `/api/device-actions`, `/api/email-templates`, `/api/kyc`, `/api/leads`, `/api/leads/lookup-by-phone`, `/api/leads/restore`, `/api/leads/upload`, `/api/license-expiry-reminder`, `/api/mobile/call-sync`, `/api/mobile/device`, `/api/mobile/device-actions`, `/api/mobile/fcm-token`, `/api/mobile/incoming-call`, `/api/profile`, `/api/projects`, `/api/reports`, `/api/reports/agents`, `/api/reports/schedules`, `/api/settings/company`, `/api/settings/inactivity`, `/api/signup`, `/api/sms-templates`, `/api/tenant/settings`, `/api/tenant/users`, `/api/transactions`, `/api/transactions/proof`, `/api/webhook`, `/api/whatsapp-templates`

---

## Agent rules

Read the sections of this file that relate to your task before changing code. If a document and the code disagree, stop and ask.

### 1. Always
1. **Inspect first.** Open the relevant files, their imports and their callers before editing.
2. **Reuse.** Use existing components, `lib/` helpers and CSS classes. Do not create a second way to do the same thing.
3. **Small, focused changes.** One task per change. No unrelated edits, renames or reformatting.
4. **Ask when blocked.** If a requirement is ambiguous or a decision is marked **[DECISION]** in the docs, ask. Do not silently change requirements.
5. **Keep the project building.** `npm run build` must pass (Vercel fails on build errors).
6. **Report** changed files, what was tested and remaining risks.

### 2. Project stack and structure
- Next.js 16 App Router, JavaScript (`.js`/`.jsx`), React 18.3, Supabase, Vercel, Kotlin Android WebView.
- Pages: `app/`. API: `app/api/<resource>/route.js`. Screens: `app/components/<area>/`. Shared logic: `lib/`. Styles: `app/globals.css`. SQL: `supabase/`.
- Import alias: `@/` (see `jsconfig.json`).
- Do not grow `app/portal/page.js`. Put new logic in components or `lib/`.
- Do not edit root-level duplicate files (`globals.css`, `TransactionSection.jsx`, `chatFaq.js`, `chatPublic.server.js`). Use the copies in `app/` and `lib/`.

### 3. Code quality and naming
- Components: `PascalCase.jsx`. Helpers: `camelCase.js`. Routes: lowercase folders.
- CSS classes use the screen's prefix (see the Design section §5). New shared classes use `.cl-`.
- Functions do one thing; extract a helper when logic repeats 3 times.
- No dead code, commented-out blocks or `console.log` left behind.
- Comments explain **why**, in plain English.

### 4. UI rules (current refactor)
- **UI-only changes** unless the task says otherwise: do not change business logic, RBAC, state flows, API calls or payloads.
- Move inline layout styles (`style={{}}`) into named classes in `app/globals.css`.
- Grids: 1 column phone, 2 tablet, 3–4 desktop. Wide tables scroll or become cards on phones. Modals are full-screen or bottom sheets on phones.
- Every screen has clear loading, empty, error and disabled states.
- Output **complete files** for every file changed in a batch (no partial snippets), unless asked for a diff.

### 5. Dependencies
- Current runtime dependencies: `@supabase/supabase-js`, `next`, `qrcode`, `react`, `react-dom`. Do not add packages without approval.
- No UI libraries, state libraries or ORMs.

### 6. Type safety and validation
- The project is JavaScript. Validate every API input on the server (type, length, allowed values). Add JSDoc types for new shared helpers.
- Never trust client-sent `tenant_id`, `role` or `user_id`; derive them from the verified caller.

### 7. Error handling
- API: return `{ error }` with the correct status. No stack traces or raw database errors to the client.
- UI: plain message + retry; keep what the user typed.
- Side effects (push, email, logs) must never break the main action.

### 8. Security and secrets
- Never hardcode, print or commit secrets. Service key is server-only and never uses `NEXT_PUBLIC_`.
- Never commit `.env*`, `*.jks`, `*.keystore`, `calllead-signing-secrets.txt`.
- Do not weaken auth, RLS or validation to make something work.
- Enforce authorization on the server on every route. Add the `tenant_id` filter on every service-key query.
- Respect `hide_phone_numbers` and `download_data` in responses and exports.

### 9. Database and API access
- Follow the Database section. Every new table has `tenant_id`, RLS enabled, policies and a purpose-driven index.
- Database changes are **one idempotent SQL block** in `supabase/migrations/` (`YYYYMMDD_NN_name.sql`), run in Supabase **before** the code that needs it. Never drop columns in the same release that stops using them.
- Follow the API section conventions. Do not change an existing route's payload shape.
- Before deleting any file, search for every import and reference (a past deletion of `LeadRecordings` broke the Vercel build). List files to delete, then wait for confirmation.

### 10. Testing
- No automated tests exist yet. For every change, give a short **manual test list** (login role, steps, expected result).
- For new API logic, add tests once a runner is approved. Test tenant isolation, permissions and failure cases first.
- Do not modify behaviour just to make a test pass.

### 11. Documentation
- Update the "Project guide" section of this file when you add, move or remove a file.
- Update the relevant `docs/*.md` when behaviour, schema or API changes.

### 12. Git and change discipline
- Small commits, one purpose each, clear message (`area: what changed`).
- Never commit build output, secrets or large binaries.
- No force-push to `main`. Android release tags: `android-vX.Y.Z`.
- Deliver changes as only the new/changed files, same paths as the repo.

### 13. Working style with the owner
- The owner is on a limited token budget. Be concise. Work **one stage per message**, then stop and wait for "next".
- Do not rewrite unrelated code. Do not add features that are not in the PRD.

---

## Project guide (files and folders)

Next.js 16 (website, portal, API) + Supabase (database, login, storage) + Android app (Kotlin WebView) + Firebase push. Hosted on Vercel.

**Flow:** browser or app → `app/portal/page.js` → components → `app/api/*` → Supabase.

### Root and setup
| File | What it holds |
|---|---|
| `package.json`, `package-lock.json` | Dependencies and npm scripts |
| `next.config.js` | Next.js settings, APK download headers |
| `vercel.json` | Vercel build command and region (Mumbai) |
| `jsconfig.json` | `@/` import alias |
| `.gitignore`, `android-app/.gitignore` | Files never committed |
| `.github/workflows/android-apk.yml` | Builds the APK on GitHub |
| `supabase/schema.sql` | Database tables, keys, indexes, security policies |
| `supabase/schema_full.sql` | `schema.sql` plus the later additions; use this for an empty database |
| `supabase/config.toml` | Local Supabase CLI settings |
| Android app setup (below) | Android setup steps |
| Testing and Play Store (below) | Testing and Play Store checklist |
| `public/downloads/README.txt` | Note for the APK download folder |

### Pages (`app/`)
| File | What it holds |
|---|---|
| `layout.js`, `globals.css` | Common page shell and portal styles |
| `portal/page.js` | Main CRM screen: login, session, tabs, data loading |
| `signup/page.js` | New company trial signup |
| `reset-password/page.js` | Set a new password from the email link |
| `(site)/page.js` | Website home page |
| `(site)/features`, `pricing`, `contact`, `download`, `privacy`, `terms`, `cookies`, `refunds` (`page.js` in each) | Website pages |
| `(site)/layout.js`, `(site)/site.css` | Website header, footer and styles |
| `manifest.js`, `robots.js`, `sitemap.js` | Install-to-home-screen and search engine files |
| `icon.jsx`, `icon-192/route.js`, `icon-512/route.js`, `opengraph-image.jsx` | App icons and link preview image |

### API (`app/api/.../route.js`)
| Route | Purpose |
|---|---|
| `auth/session` | Login sessions: one web + one mobile per calling user |
| `auth/login` | Sign in; counts wrong passwords and blocks after 3 |
| `auth/password` | Forced password change and privacy consent |
| `auth/unlock` | Blocked and inactive users; inactivity days |
| `billing/profile` | Customer billing address and contact |
| `auth/check-seat` | License seat check |
| `signup` | Trial signup and verification email |
| `profile` | Own profile |
| `tenant/users` | Company users |
| `admin/tenants` | Companies and license blocks |
| `settings/inactivity` | Auto-logout time |
| `kyc` | Company KYC documents and approval |
| `transactions`, `transactions/proof` | License payments and payment proof |
| `activity-logs` | Admin actions and login history |
| `projects` | Campaigns: create, edit, delete |
| `campaigns/members` | Who works on a campaign |
| `campaigns/[id]/ingest` | Bulk/API lead import into a campaign |
| `campaigns/[id]/import-logs` | Import history and progress |
| `leads` | Prospects: list, add, edit, delete |
| `leads/upload` | CSV lead upload |
| `leads/lookup-by-phone` | Find a lead by phone number (no caller in this repo) |
| `calls` | Call history and dispositions |
| `calls/webhook` | Call events from the calling system (secret protected) |
| `webhook` | Call events from a telephony system (secret protected) |
| `call-config` | Campaign fields, forms, dispositions, templates |
| `campaign-statuses` | Lead statuses |
| `email-templates`, `sms-templates`, `whatsapp-templates` | Message templates |
| `channel-sends` | Count of SMS / WhatsApp / email opened |
| `reports` | Report data |
| `device-actions` | Laptop sends call/SMS/WhatsApp/email to phone |
| `mobile/device` | Link or unlink a phone |
| `mobile/fcm-token` | Save the phone's push token |
| `mobile/device-actions` | Phone collects actions sent from laptop |
| `mobile/call-sync` | Upload phone call log |
| `mobile/incoming-call` | Incoming call alert to the laptop |

### Screens (`app/components/`)
| File | What it holds |
|---|---|
| `PortalHeader.jsx` | Top bar and tabs |
| `TenantScopeBar.jsx` | Company picker for super admin / NOC |
| `CampaignsSection.jsx` | Campaigns tab |
| `DialerSection.jsx` | Dialer tab |
| `FollowUpsSection.jsx`, `FollowUpAlertsBanner.jsx` | Follow-ups and reminders |
| `ReportsSection.jsx` | Reports tab |
| `ProfileSection.jsx` | Profile tab |
| `TeamLicensesSection.jsx` | Users and license seats |
| `TenantsSection.jsx` | Company management |
| `TransactionSection.jsx` | Payments |
| `AccountGate.jsx` | Password change and consent screen after sign in |
| `account-setup/UserStatus.jsx` | User status and dormant account setting |
| `billing/BillingDetailsForm.jsx` | Billing details, inside the KYC tab |
| `CookieNotice.jsx` | Cookie notice |
| `SiteChatLoader.jsx` | Chat widget on website pages only |
| `AccountSetupSection.jsx` | Account setup and settings |
| `IncomingCallBanner.jsx` | Incoming call card on laptop |
| `MobileActionInbox.jsx` | Action cards inside the Android app |
| `ChannelHandoffHost.jsx` | "Laptop or mobile?" choice and messages |
| `CallSourceBadge.jsx` | Call source and status labels |
| `account-setup/GlobalCampaignDefaultsTab.jsx` | Default campaign setup |
| `account-setup/GlobalStaffAccessTab.jsx` | Platform staff permissions |
| `account-setup/KycVerificationTab.jsx` | KYC review |
| `account-setup/LicenseHistoryTab.jsx` | License history |
| `campaign/CampaignMembersTab.jsx` | Campaign members |
| `campaign/CampaignPendingCallsTab.jsx` | Pending calls queue |
| `campaign/CampaignProspectsTab.jsx` | Campaign prospects and upload |
| `campaign/CampaignSettingsTab.jsx` | Campaign settings |
| `campaign/pending-calls/ActiveCallingWorkspace.jsx` | Calling screen |
| `campaign/pending-calls/PendingCallsQueueTable.jsx` | Queue table |
| `campaign/pending-calls/queueSelectors.js` | Queue filtering and sorting |
| `campaign/pending-calls/templateMerge.js` | Fills template variables, places calls |
| `campaign/settings/CampaignFieldsSection.jsx` | Custom fields |
| `campaign/settings/DispositionsSection.jsx` | Dispositions |
| `campaign/settings/DispositionFormsSection.jsx` | Forms per disposition |
| `campaign/settings/StatusesSection.jsx` | Lead statuses |
| `campaign/settings/EmailTemplatesSection.jsx`, `SmsTemplatesSection.jsx` | Email and SMS templates |
| `campaign/settings/TemplateVariablesPicker.jsx`, `settingsHelpers.js` | Shared settings helpers |
| `whatsapp/CampaignWhatsAppTemplatesTab.jsx` | WhatsApp templates |
| `whatsapp/whatsappHelpers.js` | **Unused** |
| `dialer-modules/DialerActiveCallCard.jsx` | Current call card |
| `dialer-modules/DialerQueueTable.jsx` | Dialer queue |
| `dialer-modules/DialerTemplateComposers.jsx` | Messages from dialer |
| `dialer-modules/dialerHelpers.js` | Dialer functions |
| `prospects/ProspectBrowseSection.jsx` | Prospect list and transfer |
| `prospects/ProspectCallWorkspace.jsx` | Single prospect calling screen |
| `prospects/ProspectEditForm.jsx` | Edit prospect |
| `filters/LeadFilterPanel.jsx`, `filters/LeadFilterBar.jsx` | Shared lead filter panel and chips (rules in `lib/leadFilters.js`) |
| `reports/AgentTrackingTab.jsx` | Agent login/activity tracking |
| `reports/ChannelSendsReport.jsx` | Message counts |
| `reports/ReportChartsPanel.jsx` | Charts |
| `reports/ReportTablesAndExports.jsx`, `reportHelpers.js` | Tables, exports, calculations |

### Shared logic (`lib/`)
| File | What it holds |
|---|---|
| `supabaseClient.js`, `supabaseServer.js`, `supabaseConfig.js` | Browser connection, server connection and caller check, config |
| `mobileAuth.js` | Android app login by device token |
| `accountSecurity.server.js` | Login block, inactivity, forced password change, consent version |
| `accessControl.js`, `hierarchy.js`, `leadScope.js`, `templateAccess.js` | Roles, permissions, who sees what |
| `channelCore.js`, `commChannelHelper.js`, `openChannel.js`, `logChannelSend.js` | Call, SMS, WhatsApp, email and templates |
| `deviceHandoff.js`, `fcmPush.js` | Laptop-to-phone alerts and Firebase push |
| `androidCallSync.js`, `callClassification.js`, `callOutcome.js`, `incomingCallContext.js`, `useCallTimer.js` | Call log sync, call direction/result, timer |
| `crmPhone.js`, `phoneIndia.js` | Phone number formatting |
| `dispositionConfig.js`, `useCampaignStatuses.js`, `globalDefaultsPreset.js` | Dispositions, statuses, starter setup |
| `ingestHelpers.js`, `leadOrigin.js`, `leadSampleHelpers.js`, `prospectHelpers.js` | Lead import, source, sample CSV, display |
| `crmHelpers.js`, `fetchAllRows.js`, `downloadGuard.js` | Fetch/CSV helpers, over-1000-row reads, download permission |
| `signupHelpers.js`, `activityTracker.js`, `sessionIdle.js`, `siteConfig.js` | Signup emails, admin log, idle rule, website settings |

### Android (`android-app/`)
| File | What it holds |
|---|---|
| `MainActivity.kt` | WebView, dialing, phone linking |
| `Push.kt` | Firebase notifications |
| `CallSync.kt`, `SyncWork.kt`, `SyncActivity.kt` | Call state, background sync, sync screen |
| `SetupActivity.kt` | Permissions screen |
| `Store.kt`, `SecureStore.kt` | Local and encrypted storage |
| `AndroidManifest.xml` | Permissions and components |
| `app/build.gradle.kts` | Server URL, version, signing |
| `build.gradle.kts`, `settings.gradle.kts`, `gradle.properties` | Gradle setup |
| `app/proguard-rules.pro`, `app/google-services.json` | Release shrink rules, Firebase config |
| `res/` | Icons, names, theme, network security, shortcuts |

### Files added since the tables above
| File | What it holds |
|---|---|
| `proxy.js` | Request guard: HTTPS, dotfiles, API origin check, body size |
| `app/(site)/{ContactForm,FeatureExplorer,OpenChatButton,ProductVideo}.jsx`, `pricing/PricingCalculator.jsx` | Website interactive parts |
| `app/components/{AuthShell,HeaderIcon}.jsx` | Sign-in shell, header button style |
| `app/components/{AppUpdateBanner,CouponOfferBanner,PlatformReminderAlert}.jsx` | App update, discount offer, expiry reminder banners |
| `app/components/HelpGuideModal.jsx`, `help/guides/*.js`, `lib/guideAccess.js` | In-app help by role |
| `app/components/account-setup/{CompanyDetailsTab,CouponsTab,TenantSettingsTab}.jsx` | Seller details, coupons, company logo |
| `app/components/billing/{RecordsDeletePanel,RecordsToolbar}.jsx` | Record filter, download, super admin delete |
| `app/components/prospects/RecycleBinModal.jsx`, `lib/leadRecycleBin.js` | Restore deleted prospects |
| `app/components/campaign/CampaignDownloadButton.jsx`, `lib/{callCsv,campaignCsv,callMerge,mergeHistory}.js` | Call and lead CSVs, joining duplicate call records |
| `app/components/reports/{AgentDurationReport,AgentReportTab,ReportGraph}.jsx`, `lib/{agentReport,agentReportData.server,durationBuckets}.js` | Agent reports and graphs |
| `app/components/reports/EmailSchedules.jsx`, `lib/{reportSchedule,reportEmail.server,workbookXml}.js` | Emailed Excel reports |
| `lib/{coupons,licenseReminders,licenseRenewal,paymentDestinations.server,paymentMail.server,pdfReceipt,approverLabel,zipBuilder}.js` | Coupons, renewals, payments, receipts |
| `lib/{companyDetails.server,companyPublic.server,appUrl,seo,siteContent}.js` | Company details, app URL, website text and SEO |
| `lib/chatAgentsAdmin.server.js` | Who may take website chats |
| `lib/{securityLog,projectGuard,validate}.js` | Security events, campaign access check, call input limits |
| `lib/{Turnstile.jsx,chunkReload.js,confirmDialog.js}` | Captcha, reload after deploy, dialogs |

### Unused files
**Safe to delete**
- Stale copies outside `app/` and `lib/`: root `components/`, `globals.css`, `theme.css`, `tokens.css`, `inline.css` (confirm no external use first)
- Old `*.patch` files

**Confirm first (may be called from outside this repo)**
- `app/api/leads/lookup-by-phone/route.js`
- `app/api/webhook/route.js`, `app/api/calls/webhook/route.js`

### Database
`schema.sql` loads into Postgres without errors (with stand-ins for Supabase login functions). Every table the code names exists.

Tables the code does not use (keep for now): `project_fields`, `user_sessions`, `follow_ups`, `calls`, `campaign_rules`, `communication_templates`, `tenant_storage`.

To rebuild, use `schema_full.sql` and then check `supabase/migrations/`: some newer objects (for example `report_schedules`) exist only in migrations. The `payment-proofs` storage bucket should be checked separately.

---

## Product requirements (PRD)

> Source of truth for product scope. Written from the existing codebase (the Project guide section, `supabase/schema.sql`, `lib/accessControl.js`, `lib/hierarchy.js`, `app/api/*`).
> Items marked **[ASSUMPTION]** are inferred and need your confirmation. Items marked **[DECISION]** need your approval.

### 1. Problem and value proposition

**Problem.** Small and mid-size Indian sales and telecalling teams run calls from spreadsheets and personal phones. Managers cannot see who called whom, what the outcome was, or which follow-ups are due. Call data stays on agents' phones.

**Value.** One multi-company (multi-tenant) CRM where:
- Leads are organised into **campaigns** and assigned to agents.
- Agents call, SMS, WhatsApp or email from one screen, with a laptop-to-phone handoff via the Android app.
- Every call is logged with a disposition, notes and follow-up date.
- Managers get reports and agent activity tracking.
- The platform owner sells **licenses (seats)**, verifies payments and KYC, and manages companies.

### 2. Target users and roles

| Role | Who | Main goals |
|---|---|---|
| `super_admin` | Platform owner | Manage all tenants, licenses, payments, coupons, staff access, platform setup |
| Global staff: `billing`, `billing_admin`, `provisioning`, `noc`, `support`, `knock` | Platform employees | Narrow, permission-based duties (see §7) |
| `tenant_admin` / `admin` | Customer company admin | Users, campaigns, settings, KYC, payments, chat settings |
| `supervisor`, `team_leader` / `team_lead` | Customer managers | Oversee agents, prospects, reports within their hierarchy |
| `agent` | Calling executive | Work the call queue, log outcomes, follow-ups |

### 3. Core user journeys

1. **Company signup and trial.** Visitor signs up → verification email → trial tenant created → admin logs in.
2. **Buy licenses.** Tenant admin opens Payments → (optional coupon) → pays → uploads payment proof → billing staff approves → seats become active in License History.
3. **KYC.** Tenant admin uploads KYC documents → platform staff approves or rejects.
4. **Set up a campaign.** Create campaign → set lead statuses, dispositions, custom fields, forms and SMS/email/WhatsApp templates → add members.
5. **Load leads.** CSV upload, or API ingest using a campaign ingest secret → import log shows progress.
6. **Make calls.** Agent opens Pending Calls / Dialer → active call card → call (laptop, or sent to phone) → disposition + form + notes + follow-up.
7. **Follow-ups.** Alerts banner and Follow-ups tab remind agents of due calls.
8. **Reports.** Managers view charts, tables, agent duration, channel sends, agent tracking; export CSV if allowed.
9. **Android app.** Agent links phone → receives call/SMS/WhatsApp/email actions from laptop → phone call log syncs back → incoming-call alert appears on laptop.
10. **Website chat (add-on).** Tenant pastes a script tag → visitor chats with FAQ bot → can request an agent → becomes a lead in the "Website Chat" campaign.
11. **License expiry reminders.** Daily cron emails tenants nearing expiry; super admin can also send a reminder manually.

### 4. Features and functional requirements

#### 4.1 Authentication and sessions
- Email + password login via Supabase Auth; password reset by email link.
- One active **web** session and one **mobile** session per calling user; seat check on login.
- Auto-logout after inactivity (per-tenant `inactivity_timeout_minutes`, default 15).
- Admin actions and login history are logged.

#### 4.2 Tenants and licensing
- Tenants have status (active / disabled / suspended / inactive), trial dates, `max_licenses`, `tenant_code`.
- License periods (seat blocks) can be added or ended by authorised staff.
- Team & Licenses screen: tenant admin creates users and assigns them to seats.

#### 4.3 Payments, KYC, coupons
- Transactions with payment proof upload and approve/reject flow.
- Receipt view (HTML) and PDF receipt.
- Coupons (percent off, optional cap, validity window, max uses, one-per-tenant, tenant-specific): super admin manages; tenant redeems on payment page; use is released when payment is rejected.
- KYC document upload and review.

#### 4.4 Campaigns
- Campaign CRUD, members, archive.
- Per-campaign: lead statuses, dispositions, custom fields, disposition forms, SMS / email / WhatsApp templates, rules.
- Global Campaign Defaults preset for new campaigns.

#### 4.5 Prospects (leads)
- Browse with filters, add, edit, transfer, soft-delete with Recycle Bin restore.
- Lookup by phone; lead origin tracking (upload, API, chat, manual).
- Over-1000-row reads must be paginated server-side.

#### 4.6 Calling
- Pending Calls queue and Dialer with active call card, templates, dispositions and forms.
- Call timer, call direction/outcome classification.
- Laptop → phone handoff for call/SMS/WhatsApp/email.
- Incoming call alert on laptop; call log sync from Android.
- Call webhook ingestion from telephony (your telephony provider), secret-protected.

#### 4.7 Follow-ups
- Scheduled follow-ups per lead; alerts banner; list with filters.

#### 4.8 Reports
- Call and disposition reports, agent duration, channel sends, agent tracking, charts.
- CSV export gated by the `download_data` permission.

#### 4.9 Account Setup (tenant) and Platform Setup (super admin)
- Company details, KYC, global campaign defaults, payments, license history, coupons, chat settings and FAQs, global staff access.

#### 4.10 Public website
- Home, features, pricing (with calculator), contact, download, privacy, terms; sitemap, robots, manifest, OG image.

#### 4.11 System check
- `/system-check` page and `admin/system-check` API for platform health.

### 5. Non-functional requirements

- **Security:** tenant isolation enforced by Supabase RLS and server-side checks; secrets only in environment variables; service key never reaches the browser.
- **Performance:** portal usable on mid-range Android phones and slow networks; lazy-load heavy modals, memoise long lists.
- **Responsive:** 1 column on phone, 2 on tablet, 3–4 on desktop; wide tables scroll or become cards; modals full-screen on phones.
- **Availability:** hosted on Vercel (Mumbai region `bom1`) + Supabase; target is simple, single-region.
- **Compliance [ASSUMPTION]:** Indian context (GST, PAN, INR, +91 phone formats); personal data of leads must be protected and exportable only with permission.
- **Auditability:** admin activity and session logs retained.

### 6. Pages and screens

| Area | Screens |
|---|---|
| Public | Home, Features, Pricing, Contact, Download, Privacy, Terms, Signup, Reset password |
| Portal tabs | Campaigns, Dialer, Follow-ups, Reports, Profile, Team & Licenses, Tenants, Payments (Transactions), Account Setup, Platform Setup |
| Campaign detail | Prospects, Pending Calls, Members, Settings, WhatsApp Templates |
| Overlays | Incoming call banner, mobile action inbox, channel handoff chooser, help guide, filter panel, recycle bin, edit forms |
| Embed | `/embed/chat` widget page |
| Admin | `/system-check` |

Every data screen must define **loading, empty, error, success and disabled** states.

### 7. Roles and permissions

- **Tenant roles** are hierarchical: agent → team leader / supervisor → tenant admin. Managers see only their downline (`lib/hierarchy.js`, `lib/leadScope.js`).
- **Global staff** use a granular capability matrix (`lib/accessControl.js`): tenants, seat blocks, license history, payment approval, KYC approval, reports, activity tracker, campaigns (view/create/edit/delete), campaign settings (view/edit), prospects (view/add/edit/delete), and `download_data`. Defaults follow separation of duties; super admin can override per user.
- **Rule:** all permission checks run on the server. The UI only hides controls.

### 8. Data requirements

Tenants, profiles, projects (campaigns), leads, calls and call logs, follow-ups, dispositions and forms, templates (SMS / email / WhatsApp), statuses, fields, device actions, mobile devices, incoming call events, license periods, transactions, KYC, coupons, chat tables, sessions and activity logs. Details are in the Database section.

**Sensitive data:** lead phone numbers and emails, PAN, GSTIN, billing address, KYC documents, payment proofs, call data.

### 9. Integrations

| Service | Purpose |
|---|---|
| Supabase | Database, auth, storage |
| Vercel | Hosting, cron (`/api/cron/license-expiry-reminders`, 04:30 UTC daily) |
| Firebase Cloud Messaging | Push to Android app |
| Brevo (Sendinblue) | Transactional email (verification, expiry reminders) |
| Any telephony provider | Call event webhooks |
| GitHub Actions | Android APK build |

### 10. Loading, empty and error states (global rules)

- **Loading:** skeleton or inline spinner, never a blank screen.
- **Empty:** short explanation + the one next action (e.g. "No prospects yet — upload a CSV").
- **Error:** plain-language message, retry where safe, no raw error text or stack traces.
- **Disabled:** show why (e.g. "Trial ended — contact billing").

### 11. MVP scope

**In scope (current product):** everything in §4.

**Out of scope for now:**
- Native iOS app (a placeholder store URL exists in config) **[ASSUMPTION]**
- AI-based chat answers (chat uses keyword FAQ matching only)
- Inbound email to leads (removed feature)
- Online payment gateway (payments are manual proof + approval) **[ASSUMPTION]**
- Fixed-amount coupons (percent only)
- Call recording (recording-related files were removed in the UI refactor) **[ASSUMPTION]**

### 12. Success criteria

- A new company can sign up, get a trial, create a campaign, upload leads and make a logged call within 15 minutes without support.
- No cross-tenant data leaks (verified by RLS and API tests).
- `next build` passes on Vercel on every push.
- Agents on a 360 px-wide phone can complete the call → disposition → follow-up flow.
- Billing staff can approve a payment and see seats activate without manual SQL.

### 13. Open decisions for you

1. **[DECISION]** Confirm the out-of-scope list in §11, especially call recording and online payments.
2. **[DECISION]** `role` naming: `admin` vs `tenant_admin`, and `team_lead` vs `team_leader` both exist in code. Keep both aliases or standardise?
3. **[DECISION]** Legacy routes (`auth/verify-admin`, `leads/inbound-email`, unused `whatsappHelpers.js`) — remove or keep?

---

## Architecture

> Describes how the product **is built today** and the rules for extending it. Source: repo code, the Project guide section, `vercel.json`, `supabase/schema.sql`.
> **[DECISION]** marks items needing your approval. **[ASSUMPTION]** marks inferred items.

### 1. Tech stack and reasoning

| Layer | Choice | Why |
|---|---|---|
| Web app + API | **Next.js 16** (App Router, JavaScript, React 18.3) | One codebase for website, portal and API routes; simple Vercel deploy |
| Database + Auth + Storage | **Supabase** (Postgres, Auth, Storage, RLS) | Managed Postgres with row-level security for multi-tenancy |
| Hosting | **Vercel**, region `bom1` (Mumbai) | Low latency for Indian users; zero-ops |
| Android app | **Kotlin WebView shell** + Firebase Cloud Messaging | Phone-side calling, call-log sync and push, reusing the same portal UI |
| Email | **Brevo** API | Transactional email |
| Telephony | Webhooks from your telephony provider | Call events in; no telephony code in-app |
| CI | GitHub Actions (`android-apk.yml`) | APK builds on tag `android-v*` |
| Libraries | `@supabase/supabase-js`, `qrcode` only | Keep dependencies minimal |

No TypeScript, no state library, no UI library, no ORM. **[DECISION]** keep JavaScript, or plan a gradual JSDoc/TypeScript move later.

### 2. High-level architecture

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

### 3. Frontend architecture

- `app/portal/page.js` (~2,700 lines) is the portal shell: login, session, tabs, top-level data loading. **Do not grow it further.** New logic goes into components or `lib/`.
- Screens live in `app/components/`, grouped by area: `campaign/`, `prospects/`, `dialer-modules/`, `reports/`, `account-setup/`, `billing/`, `whatsapp/`, `help/`.
- Styles: one portal stylesheet `app/globals.css`; website styles in `app/(site)/site.css` (see the Design section).
- Components fetch from `/api/*` (or use the browser Supabase client only where RLS is sufficient). **[ASSUMPTION]**
- Heavy modals are lazy-loaded; long lists memoised.

### 4. Backend architecture

- Route handlers in `app/api/**/route.js`, one folder per resource, exporting `GET/POST/PATCH/PUT/DELETE`.
- Every protected route: read the bearer token → verify with Supabase → load profile (role, tenant, permissions) → authorise → query with the **service client** scoped by `tenant_id`.
- `lib/supabaseServer.js` caches caller lookups for 20 s per token. Trade-off: a role change or deactivation can take up to 20 s to apply.
- Business rules live in `lib/` (see §5), not in components.

### 5. Shared logic (`lib/`)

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

### 6. Data flow examples

1. **Agent saves a call:** Active call card → `POST /api/calls` → server checks role + lead scope → inserts `calls`/`call_logs`, optional `follow_ups` → returns saved row → UI shows toast and loads next lead.
2. **Laptop → phone call:** Web `POST /api/device-actions` (status `pending`) → FCM push → Android `GET /api/mobile/device-actions` → dials → `POST /api/mobile/call-sync` → server writes call log.
3. **Payment:** Tenant `POST /api/transactions` (+ coupon validate) → `POST /api/transactions/proof` → billing staff `PATCH /api/transactions` (approve) → license period created. Rejection calls `release_coupon`.
4. **Chat widget:** Script tag → `/api/chat/public/*` with tenant public key → service-key writes; visitor token stored only as SHA-256 hash.

### 7. Folder structure (current)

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
public/            calllead-chat.js, downloads/
doc/               setup and test guides
docs/              (new) PRD, DESIGN, ARCHITECTURE, DATABASE, API, prompts
.github/workflows/ android-apk.yml
```

**Cleanup [DECISION]:** root-level duplicates `globals.css`, `TransactionSection.jsx`, `chatFaq.js`, `chatPublic.server.js`, and `globals_reminder_append.css` look like stray copies. Compare with `app/` and `lib/` copies, then delete.

### 8. Authentication and authorization

- **Web:** Supabase Auth (email + password); JWT sent as bearer token to `/api/*`.
- **Sessions:** `user_sessions` enforces one web + one mobile session per calling user; `/api/auth/check-seat` validates seats; inactivity auto-logout per tenant.
- **Mobile:** device token (hashed in `mobile_devices.token_hash`), verified by `lib/mobileAuth.js`.
- **Roles:** `super_admin`, `tenant_admin`/`admin`, `supervisor`, `team_leader`/`team_lead`, `agent`, plus global staff (`billing`, `billing_admin`, `noc`, `support`, `knock`, `provisioning`) with granular permissions.
- **Rule:** the server is the only authority. UI hiding is cosmetic.
- **Tenant isolation:** `tenant_id` on every table + RLS using `current_user_role()` and `current_user_tenant_id()`. API routes using the service key **must** add the tenant filter manually because service keys bypass RLS.

### 9. External services

| Service | Used in | Secrets |
|---|---|---|
| Supabase | everywhere | `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` (server only) |
| Brevo | signup email, expiry reminders | `BREVO_API_KEY` |
| Firebase FCM | `lib/fcmPush.js` | `FIREBASE_SERVICE_ACCOUNT_BASE64` or `_JSON`, `FIREBASE_PROJECT_ID` |
| Telephony webhooks | `/api/calls/webhook`, `/api/webhook` | `CALLLEAD_WEBHOOK_SECRET`, `WEBHOOK_SECRET` |
| Vercel Cron | expiry reminders | `CRON_SECRET` |

### 10. AI architecture

None. Chat uses keyword FAQ matching (`chatFaq.js`). Out of scope for MVP.

### 11. Environment configuration

Full list in the API section §9. Rules:
- Server-only secrets never use the `NEXT_PUBLIC_` prefix.
- Local: `.env.local` (git-ignored). Production: Vercel project settings.
- `supabaseConfig.js` contains a **publishable** key and project URL as fallback defaults. That is acceptable (public by design), but **[DECISION]** move them to env-only so a project change needs no code change.

### 12. Error handling

- API routes return JSON `{ error: "message" }` with the right HTTP status; never raw DB errors or stack traces.
- UI shows plain messages with retry; keeps entered data.
- Fire-and-forget side effects (push, email, activity log) must not fail the main action; log the failure.
- `/system-check` shows missing env vars and connectivity.

### 13. Security boundaries

1. **Browser** — untrusted. Holds only the publishable key and the user's JWT.
2. **API routes** — trusted; verify caller, enforce role/permission/tenant.
3. **Service key** — server only, never logged, never sent to the client.
4. **Webhooks / ingest / cron** — shared-secret protected; compare in constant time **[ASSUMPTION: verify]**.
5. **Public chat routes** — public key + allowed domains + DB-counted rate limits.
6. **Android** — device token, hashed server-side; signing keystore never in git.

### 14. Testing and deployment

- **Today:** no automated tests exist in the repo. Manual guides: System test guide (below), Testing and Play Store (below).
- **MVP target:** add API tests for tenant isolation, permissions, payments/coupons and webhooks; a smoke e2e for login → call → disposition. **[DECISION]** choose a runner (Vitest/Jest + Playwright suggested).
- **Deploy:** push to `main` → Vercel build (`npm run build`) → production. Database changes are run manually in the Supabase SQL editor from versioned SQL files. **[DECISION]** adopt `supabase/migrations/` for all changes.
- **Android:** tag `android-vX` → GitHub Action builds a signed APK.

### 15. MVP vs future scale

| Now (MVP) | Later |
|---|---|
| Single region, single Supabase project | Read replicas, separate staging project |
| Manual payment approval | Payment gateway (schema already has `gateway*` columns) |
| In-process caching | Redis/edge cache |
| Keyword chat | AI answers |
| Manual SQL migrations | Migration pipeline in CI |

### 16. Rules for extending

- Add features by adding a route + component + `lib/` helper. Do not rewrite existing flows.
- Keep `portal/page.js` from growing.
- No new dependency without approval.
- Every new table: `tenant_id`, RLS enabled, policies, index for its main query.

---

## Database

> Source: `supabase/schema.sql` (snapshot of 31 public tables + later additions). Describes the model and the rules for changing it.
> **[DECISION]** = needs your approval. **[ASSUMPTION]** = inferred, verify against the live database.

### 1. Technology

- **PostgreSQL on Supabase** (Auth, Storage, RLS).
- Project URL region: managed by Supabase; app hosted in Mumbai.
- Helper SQL functions the policies depend on: `current_user_role()`, `current_user_tenant_id()`, `crm_auth_tenant_id()`. They are **not defined in `schema.sql`** — export and add them. **[DECISION]**

### 2. Tables by domain

#### Tenancy and people
| Table | Purpose | Key columns |
|---|---|---|
| `tenants` | A customer company | `id`, `name`, `status` (active/disabled/suspended/inactive), `max_licenses`, `license_type`, `trial_starts_at/ends_at`, `tenant_code`, billing + KYC text fields, `inactivity_timeout_minutes`, `telephony_config` (jsonb) |
| `profiles` | A user (1:1 with auth user) | `id`, `tenant_id`, `role`, `is_active`, `reports_to`, `phone_number`, `permissions`, `visible_tabs`, `hidden_tabs` |
| `user_sessions` | Active web/mobile sessions | `user_id`, `device_type`, `token_hash`, `enforce_single`, `revoked_at` |
| `user_session_logs` | Login history | `status`, `logged_in_at`, `ended_at`, `end_reason`, `ip_address` |
| `admin_activity_logs` | Audit trail | `actor_*`, `category`, `action`, `entity_*`, `details` |

#### Campaigns and configuration
| Table | Purpose |
|---|---|
| `projects` | Campaigns (`name`, `status`, `ingest_token`, `hide_phone_numbers`) |
| `campaign_members` | Who works on a campaign |
| `campaign_statuses` | Lead statuses (name, type, color, order) |
| `dispositions` | Call outcomes (requires_followup, linked_status, call_result, sub-dispositions) |
| `campaign_forms` | Forms linked to dispositions (`fields` jsonb) |
| `project_fields`, `call_fields` | Custom lead / call fields |
| `campaign_rules` | Trigger → action rules |
| `campaign_sms_templates`, `campaign_email_templates`, `campaign_whatsapp_templates`, `communication_templates` | Message templates |
| `campaign_import_logs` | CSV/API import history |

#### Leads and calls
| Table | Purpose |
|---|---|
| `leads` | Prospects (`customer_name`, `phone`, `email`, `custom_data`, `call_status`, `assigned_to`, `last_called_at`) |
| `calls` | Simple call record (`disposition`, `notes`, `duration_seconds`) |
| `call_logs` | Detailed call record (`call_state`, `disposition_id`, `call_custom_data`, `raw_webhook_payload`) |
| `follow_ups` | Scheduled callbacks (`scheduled_at`, `status`) |
| `channel_send_logs` | SMS / WhatsApp / email opens |

#### Mobile / device
| Table | Purpose |
|---|---|
| `mobile_devices` | Linked phones (`token_hash`, `fcm_token`, `revoked_at`) |
| `device_actions` | Laptop → phone actions (`pending` → done) |
| `device_calls` | Calls synced from phone |
| `incoming_call_events` | Incoming call alerts for laptop |

#### Licensing and money
| Table | Purpose |
|---|---|
| `license_periods` | Seat blocks (`seat_count`, `starts_at`, `ends_at`) |
| `license_expiry_reminders`, `license_expiry_reminder_log` | Reminder history |
| `tenant_kyc` | KYC details and status |
| `tenant_storage` | Storage quota and retention |
| `transactions` | Payments (`amount`, `status`, `seats_added`, `duration_days`, gateway fields, `metadata`) |
| `coupons`, `coupon_redemptions` | Discounts and usage (`applied` / `cancelled`) |

#### Newer tables
`company_settings`, `consent_records`, `user_security`, `coupons`, `coupon_redemptions`, `deleted_leads`, `report_schedules`, `channel_send_logs`, `license_expiry_reminder_log`, `chat_rate_events`.

#### Chat (added after snapshot — see Website chat project plan (below))
`chat_settings`, `chat_faqs`, `chat_conversations`, `chat_messages`, `chat_rate_events`. **Not in `schema.sql`** — add. **[DECISION]**

### 3. Relationships (summary)

```
tenants 1─* profiles
tenants 1─* projects 1─* leads 1─* calls / call_logs / follow_ups
projects 1─* dispositions / statuses / forms / fields / templates / members
profiles 1─* leads (assigned_to), calls (user_id), follow_ups (agent_id)
tenants 1─* license_periods / transactions / tenant_kyc
coupons 1─* coupon_redemptions *─1 transactions
profiles 1─* mobile_devices / device_actions / user_sessions
```

```mermaid
erDiagram
  TENANTS ||--o{ PROFILES : has
  TENANTS ||--o{ PROJECTS : owns
  PROJECTS ||--o{ LEADS : contains
  LEADS ||--o{ CALLS : has
  LEADS ||--o{ CALL_LOGS : has
  LEADS ||--o{ FOLLOW_UPS : has
  PROJECTS ||--o{ DISPOSITIONS : defines
  TENANTS ||--o{ LICENSE_PERIODS : buys
  TENANTS ||--o{ TRANSACTIONS : pays
  COUPONS ||--o{ COUPON_REDEMPTIONS : used_in
  TRANSACTIONS ||--o{ COUPON_REDEMPTIONS : applies
  PROFILES ||--o{ MOBILE_DEVICES : links
```

### 4. Constraints and validation

- Primary keys are `uuid` with `gen_random_uuid()`.
- `tenants.status` and `max_licenses >= 0` have CHECK constraints.
- `coupons`: unique index on `upper(code)`; percent 1–100 **[add CHECK]**.
- **Gaps to review [DECISION]:**
  - Both `project_id` and `campaign_id` exist on many tables (`dispositions`, `follow_ups`, `campaign_members`, `campaign_statuses`, `call_fields`, `project_fields`). This duplication risks drift. Pick one and migrate.
  - Both `calls` and `call_logs` store call outcomes. Document which is source of truth per report.
  - `recording_url`, `recording_*` columns remain although recording UI was removed. Drop after confirming no data is needed.
  - Phone uniqueness per campaign is not enforced in the schema (import logic handles it). Consider a unique index on `(tenant_id, project_id, normalized_phone)` **[ASSUMPTION]**.

### 5. Indexes

The snapshot has ~94 index/constraint lines. Rules for new ones, based on real queries:
- `leads (tenant_id, project_id, assigned_to, call_status)` for queues.
- `leads (tenant_id, phone)` for lookup-by-phone.
- `follow_ups (tenant_id, agent_id, status, scheduled_at)` for alerts.
- `call_logs (tenant_id, project_id, created_at)` and `(agent_id, created_at)` for reports.
- `device_actions (user_id, status, created_at)` for the phone inbox.
- Check what exists before adding; no duplicates.

### 6. Ownership and authorization

- Every business table has `tenant_id`.
- **Tenant users:** policies `tenant_all_*` allow rows where `tenant_id = current_user_tenant_id()`.
- **Super admin:** `super_admin_all_*` policies allow everything.
- **Personal tables** (`device_actions`, `incoming_call_events`): own rows only (`user_id = auth.uid()`).
- **Logs** (`admin_activity_logs`): service role only.
- **Gaps:** `calls`, `channel_send_logs`, `device_calls`, `mobile_devices`, `tenant_storage`, `user_sessions`, `campaign_*` templates have RLS **enabled** but **no policy appears in the snapshot**. That means only the service key can use them. Confirm this is intended **[DECISION]**.
- **Important:** tenant policies on `leads` allow any user in the tenant to read all leads at DB level. Role-based scoping (agent sees only own leads) is enforced in API code (`lib/leadScope.js`). Never let the browser query `leads` directly with the user token for agents. **[ASSUMPTION: verify]**

### 7. Sensitive data

| Data | Where | Handling |
|---|---|---|
| Lead phone, email | `leads`, `calls` | Tenant-scoped; hidden by `hide_phone_numbers`; export needs `download_data` |
| PAN, GSTIN, billing address | `tenants`, `tenant_kyc` | Billing/super admin only |
| KYC documents, payment proofs | Supabase Storage | Private bucket, signed URLs |
| Webhook payloads | `call_logs.raw_webhook_payload` | May hold phone numbers; limit retention |
| Session / device tokens | `token_hash` columns | Hash only, never plain |
| Chat visitor token | stored as SHA-256 hash | Never log |

### 8. Migrations and seed

- **Today:** one snapshot file plus manual SQL blocks run in the Supabase SQL editor.
- **Plan [DECISION]:** create `supabase/migrations/YYYYMMDD_NN_name.sql`, one SQL block per change, idempotent (`IF NOT EXISTS`), run in order. `schema.sql` regenerated after each release.
- **Rules:** additive first; never drop a column in the same release that stops using it; back up before destructive SQL.
- **Seed:** `globalDefaultsPreset.js` provides starter campaign defaults; chat starter FAQs seed on enable. No other seed data.

### 9. Backup and recovery

- Use Supabase backups (daily on paid plans; Point-in-Time Recovery if enabled). **[ASSUMPTION: confirm plan]**
- Quarterly: restore a backup into a scratch project and run `/system-check`.
- Storage buckets (KYC, proofs) need their own backup/export plan. **[DECISION]**
- Keep `schema.sql` in git as the rebuild reference.

---

## API

> Source: `app/api/**/route.js`, `lib/supabaseServer.js`, `lib/mobileAuth.js`. Methods below were read from the code; **request/response shapes are summarised and must be verified per route before changing** **[ASSUMPTION]**.

### 1. Conventions

- Base path `/api`. Route handlers only (Next.js App Router). JSON in, JSON out.
- **Auth:** `Authorization: Bearer <Supabase JWT>` for web; device token for `/api/mobile/*`; shared secret for webhooks, ingest and cron; public key for `/api/chat/public/*`.
- **Authorization is server-side**: role, permission (`lib/accessControl.js`), hierarchy (`lib/hierarchy.js`, `lib/leadScope.js`) and `tenant_id` are checked in every route. Service key bypasses RLS, so tenant filters are mandatory.
- **Errors:** `{ "error": "plain message" }` with 400 (validation), 401 (not logged in), 403 (forbidden), 404, 409 (conflict/duplicate), 429 (rate limit), 500 (generic, no internals).
- **Success:** `{ "data": ... }` or the resource directly — keep each route's existing shape; do not change payloads.
- **Pagination:** reads above 1000 rows use `lib/fetchAllRows.js`; list routes accept `limit`/`offset` or page params where already supported.
- **Validation:** trim strings, normalise phones (`lib/phoneIndia.js`), reject unknown roles, cap payload sizes.

### 2. Endpoints

OPTIONS handlers on public chat routes are not listed.

#### Auth, profile and settings
| Route | Methods | Purpose |
|---|---|---|
| `auth/check-seat` | GET | Does the user have a licence seat? |
| `auth/login` | POST | Sign in; blocks after 3 wrong passwords |
| `auth/password` | GET, POST | Forced password change and policy consent |
| `auth/session` | POST | Register/refresh session (1 web + 1 mobile) |
| `auth/unlock` | GET, POST, PUT | User status, unblock, inactivity days |
| `profile` | GET, PATCH | Own profile |
| `settings/company` | GET, PUT | Company (seller) details |
| `settings/inactivity` | PATCH | Auto-logout minutes |
| `signup` | GET, POST | Trial signup and verification |

#### Tenants and users
| Route | Methods | Purpose |
|---|---|---|
| `activity-logs` | GET | Admin activity and login history |
| `admin/system-check` | GET, POST | Health and configuration check |
| `admin/tenants` | GET, POST, PATCH, DELETE | Companies and seat blocks |
| `admin/tenants/users` | GET, POST, PATCH, DELETE | Users of a selected company |
| `tenant/settings` | GET, PATCH | Company settings, including logo |
| `tenant/users` | GET, POST, PATCH, DELETE | Company users |

#### Billing, KYC and cron
| Route | Methods | Purpose |
|---|---|---|
| `billing/pay-info` | GET | Payment details and UPI amount (worked out on server) |
| `billing/profile` | GET, PUT | Customer billing details |
| `billing/records` | POST | Billing records and exports |
| `coupons` | GET, POST, PATCH, DELETE | Coupon management |
| `coupons/validate` | GET, POST | Check a coupon |
| `cron/license-expiry-reminders` | GET | Daily licence reminders |
| `cron/report-emails` | GET | Daily emailed reports |
| `kyc` | GET, POST, PATCH | KYC documents and review |
| `license-expiry-reminder` | GET, POST | Manual expiry reminder |
| `transactions` | GET, POST, PATCH | Licence payments: create, approve, reject |
| `transactions/proof` | POST | Upload payment proof |

#### Campaigns and configuration
| Route | Methods | Purpose |
|---|---|---|
| `call-config` | GET, POST, PATCH, DELETE | Campaign fields, forms, dispositions |
| `campaign-statuses` | GET, POST, PATCH, DELETE | Lead statuses |
| `campaigns/[id]/import-logs` | GET, POST, PATCH, DELETE | Import history |
| `campaigns/[id]/ingest` | POST | Lead import by API or login |
| `campaigns/[id]/ingest-key` | GET | One campaign's API key (admins) |
| `campaigns/members` | GET, POST, DELETE | Campaign members |
| `email-templates` | GET, POST, PATCH, DELETE | Email templates |
| `projects` | GET, POST, PATCH, DELETE | Campaigns |
| `sms-templates` | GET, POST, PATCH, DELETE | SMS templates |
| `whatsapp-templates` | GET, POST, PATCH, DELETE | WhatsApp templates |

#### Leads, calls and reports
| Route | Methods | Purpose |
|---|---|---|
| `calls` | GET, POST | Call history and dispositions |
| `calls/export` | GET | Call-by-call export for one campaign, scoped by role |
| `calls/webhook` | POST | Telephony events (secret) |
| `channel-sends` | POST, GET | SMS / WhatsApp / email opened counts |
| `leads` | GET, POST, PATCH, DELETE | Prospects |
| `leads/lookup-by-phone` | GET | Find a lead by phone (no caller in repo) |
| `leads/restore` | GET, POST, DELETE | Recycle bin |
| `leads/upload` | POST | CSV lead upload |
| `reports` | GET | Report data |
| `reports/agents` | GET | Agent reports and CSV |
| `reports/schedules` | GET, POST, PATCH, DELETE | Emailed report schedules (admins) |
| `webhook` | GET, POST | Telephony events (secret) |

#### Mobile and devices
| Route | Methods | Purpose |
|---|---|---|
| `device-actions` | GET, POST | Laptop sends an action to the phone |
| `mobile/call-sync` | POST, GET | Upload phone call log |
| `mobile/device` | POST, DELETE | Link or unlink a phone |
| `mobile/device-actions` | GET, POST | Phone collects actions |
| `mobile/fcm-token` | POST | Save push token |
| `mobile/incoming-call` | POST | Incoming call alert |

#### Chat
| Route | Methods | Purpose |
|---|---|---|
| `chat/agent/alerts` | GET | Open chats needing reply; runs timeout sweep |
| `chat/agent/availability` | GET, POST | Agent chat on/off |
| `chat/agent/conversations` | GET | Own chats (supervisors: all) |
| `chat/agent/end` | POST | End a chat |
| `chat/agent/messages` | GET | Messages of a chat |
| `chat/agent/ping` | POST | Agent presence |
| `chat/agent/send` | POST | Reply to visitor |
| `chat/agents` | GET, POST, DELETE | Manage chat campaign members |
| `chat/faqs` | GET, POST, PATCH, DELETE | Website chat answers |
| `chat/lead-history` | GET | Website chats of one lead |
| `chat/public/ask` | POST | Visitor question to FAQ |
| `chat/public/config` | GET | Widget settings |
| `chat/public/send` | POST | Visitor message (conversation id + private token) |
| `chat/public/start` | POST | Start a chat |
| `chat/public/status` | GET | Chat status |
| `chat/public/suggest` | GET | Typing suggestions |
| `chat/reports` | GET | Chat report |
| `chat/settings` | GET, PATCH | Chat settings |

#### Public website
| Route | Methods | Purpose |
|---|---|---|
| `brand` | GET | Public: where the logo is switched on |
| `consent` | POST | Visitor policy acceptance |
| `contact` | POST | Public contact form (email) |

### 3. Authentication detail

| Caller | Credential | Checked by |
|---|---|---|
| Portal user | Supabase JWT | `lib/supabaseServer.js` (caller cache 20 s) |
| Android app | Device token (hash stored) | `lib/mobileAuth.js` |
| Telephony | `CALLLEAD_WEBHOOK_SECRET` / `WEBHOOK_SECRET` | Route code |
| Lead ingest | Per-campaign key (HMAC of `CAMPAIGN_INGEST_SECRET` and campaign id), or a signed-in user; legacy shared `CAMPAIGN_INGEST_SECRET` while `CAMPAIGN_INGEST_ALLOW_SHARED` ≠ false | Route code |
| Cron | `CRON_SECRET` bearer | Route code |
| Chat widget | Tenant `public_key` + allowed domains | `chatPublic.server.js` |

**Decision:** set `CAMPAIGN_INGEST_ALLOW_SHARED=false` once all integrations use per-campaign keys. **[DECISION]**

### 4. External APIs

- **Brevo** — send email. Fail gracefully; log failure; never block the main action.
- **Firebase FCM** — push to phone. Token errors (unregistered) clear the stored token.
- **Telephony** — inbound webhooks only; respond 2xx fast, process idempotently (dedupe on `external_call_id`).

### 5. Webhooks and verification

- Both webhooks compare the secret in constant time. `/api/webhook` also accepts an HMAC of the body, and skips the check only in development when no secret is set.
- Secrets are global, not per company. `calls/webhook` takes `tenant_id` from the body; `/api/webhook` updates `call_logs` by `external_call_id` only.
- `raw_webhook_payload` may contain phone numbers.

### 6. Rate limiting

- `lib/rateLimit.js` counts in `chat_rate_events` and falls back to per-instance memory.
- Used on login, signup, public chat, coupon check, payment proof upload and consent. The contact form and typing suggestions use memory only.
- **Gap:** no limit was found on ingest or webhook routes.

### 7. Failure handling

- Timeouts on every external call.
- Retries only for idempotent operations (email send is not retried automatically).
- Duplicate protection: coupon redemption and payment approval must be idempotent (`release_coupon` only affects `applied`).
- Return 502/503 style messages as plain text to the UI, not provider errors.

### 8. Data privacy

- Never log tokens, secrets, full phone numbers or KYC details.
- `calls/export` is limited by role and campaign. `download_data` is checked mainly in the browser (`lib/downloadGuard.js`); server check seen in `reports/agents`.
- Rule: respect `hide_phone_numbers` in every response. **Not met:** `/api/leads` and direct `leads` reads return full numbers.

### 9. Environment variables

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
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | public | Captcha on sign-in and signup |
| `CONTACT_FORM_TO`, `COMPANY_SALES_EMAIL` | server | Website enquiries and sales address |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`, `NEXT_PUBLIC_SOCIAL_LINKS` | server/public | SEO and website |
| `NEXT_PUBLIC_CHAT_KEY`, `SITE_CHAT_KEY` | public/server | Other chat key names read by code |
| `NEXT_PUBLIC_SITE_CHAT_KEY` | public | Chat key of the tenant used for chat on our own website |
| `NEXT_PUBLIC_ANDROID_VERSION`, `_ANDROID_APK_READY`, `_PLAY_STORE_URL`, `_APP_STORE_URL` | public | Download page |

Android CI: GitHub secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; variable `CRM_BASE_URL`.

### 10. Dead or legacy routes

- `auth/verify-admin` and `leads/inbound-email` have been removed.
- `leads/lookup-by-phone` has no caller in this repo; confirm external use before removing.

---

## Design

> Single source of truth for visual design and UX. Written from the existing `app/globals.css`, `app/(site)/site.css` and the UI refactor rules.
> Reusable rules only. Do not add one-off styling. **[DECISION]** marks items needing your approval.

### 1. Visual direction and principles

The portal is a **daily work tool** for agents who make many calls a day. The look is calm, light and dense-but-readable.

1. **Speed first.** The next action (call, save disposition, set follow-up) is always visible and one tap away.
2. **Consistency over decoration.** Same button, input, table, modal and badge everywhere. No gradients or shadows inside the portal except the shared card shadow.
3. **Phone-first thinking.** Agents use the Android app and phones. Design for 360 px wide, then enlarge.
4. **State is always shown.** Loading, empty, error and disabled states are designed, not left blank.
5. **Plain language.** Short labels, Indian business context (₹, +91, GST), no jargon.
6. **UI-only changes.** Redesign never alters business logic, RBAC, state flows or API calls and payloads.

### 2. Colors

Defined as CSS variables on `:root` in `app/theme.css`. Use the variable, never a new hex.

| Token | Value | Use |
|---|---|---|
| `--cl-ink` | `#101c36` | Primary text, headings |
| `--cl-muted` | `#52607a` | Secondary text, hints, table headers |
| `--cl-line` | `#dde3ec` | Card and table borders |
| `--cl-line-strong` | `#c3ccda` | Input borders, dividers |
| `--cl-surface` | `#ffffff` | Cards, modals, inputs |
| `--cl-bg` | `#f3f5f8` | Page background |
| `--cl-brand` | `#1f5fbf` | Primary buttons, links, focus ring, active tab |
| `--cl-brand-soft` | `#e8f0fb` | Selected row, active chip background |
| `--cl-danger` | `#b91c1c` | Destructive actions, errors |

**Semantic colors (to be tokenised) [DECISION]:** the CSS already uses green (`#15803d`, `#16a34a`) for success, red (`#b91c1c`, `#991b1b`, bg `#fef2f2`) for error, and blue (`#1d4ed8`) for info/links. Add `--cl-success`, `--cl-success-soft`, `--cl-danger-soft`, `--cl-info` and replace repeated hex values gradually, one stage at a time.

**Rules**
- Never rely on color alone. Pair status colors with a text label or icon.
- Text on `--cl-surface` must meet **4.5:1** contrast. `--cl-muted` is for secondary text only, not for essential labels.
- Marketing site uses a separate scoped palette (`.site` in `site.css`: brand `#1f5fbf`, dark `#12284c`, set in `app/theme.css`). Do not mix it into the portal.

### Current rules (source: `app/theme.css`)

- **Breakpoints:** 640, 768, 1024 and 1280 px (plus 479 and 1800 for very small and very large screens). 768 is where the phone bottom bar gives way to the header tabs.
- **Icons:** use `HeaderIcon`. No emoji in the portal.
- **Styles:** no static `style={{}}`; add a class. `style` is only for values computed at runtime. `app/inline.css` holds the converted former inline styles.
- **Contrast:** 4.5:1 for text. White text needs a dark fill (`#15803d`, `#047857`, `#0f766e`, `#c2410c`, `#b45309`).
- **Labels:** every input and select has a `<label>` or `aria-label`.

### 3. Typography

- **Font:** system stack only — `system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`. No web fonts (speed, data cost).
- **Form controls** inherit the font (`font-family: inherit`).
- **Mono** is allowed only for code-like text (template variables, API keys).

| Role | Size | Weight |
|---|---|---|
| Page title | 20–24 px | 700 |
| Section title | 16–18 px | 600–700 |
| Body / table | 14 px | 400 |
| Label / hint | 12–13 px | 500 / 400 |
| Button | 14–15 px | 600–700 |

- Inputs, selects and textareas are **16 px under 1024 px** wide. This stops iOS/Android zoom on focus. Do not override.
- Line height: 1.4–1.6 for body text.

### 4. Spacing and layout system

- **Spacing scale:** 4 · 8 · 12 · 16 · 24 · 32 px. Use only these.
- **Radius:** `--cl-radius` (12 px) for cards and modals; 8 px for inputs and buttons; 999 px for pills and badges.
- **Shadow:** `--cl-shadow` for cards only. Modals may add a backdrop, not a heavier shadow.
- **Page width:** content fills the width up to a max container on very large screens (≥1600 px).
- **Grids:** 1 column on phone, 2 on tablet, 3–4 on desktop.

| Breakpoint | Rule |
|---|---|
| ≤ 639 px | Phone: single column, stacked actions, bottom-sheet modals |
| 640–1023 px | Tablet: 2 columns |
| ≥ 1024 px | Desktop: 3–4 columns, side drawers |
| ≥ 1280 / 1600 px | Wider containers only; no new layouts |

- Respect safe areas (`env(safe-area-inset-*)`) — already applied on `body`.
- **No inline layout styles.** Move layout (`display`, `grid`, `gap`, `padding`, `width`) from `style={{}}` into named classes in `globals.css`. (About 210 inline `style` usages exist in components today; remove them stage by stage as each file is refactored.)

### 5. CSS organisation and naming

- One portal stylesheet: `app/globals.css`. Website styles live only in `app/(site)/site.css`.
- Classes are **prefixed per screen** to avoid collisions: `.cl-` (shared), `.s8-`, `.fux-`, `.rpt-` (reports), `.dl-` (dialer), `.cw-`, `.pc-`, `.cpt-`, `.ss-`, `.cp-`, `.au-`, `.pb-`, `.rm-`, `.prof-`, `.tx-` (transactions), `.pf-`, `.pe-`, `.mb-`, `.lh-`.
- **Rule:** new shared pieces get the `.cl-` prefix. Screen-specific pieces keep their screen's prefix.
- **Known issue:** a second `globals.css` sits in the repo root and differs from `app/globals.css`. Only `app/globals.css` is used. **[DECISION]** delete the root copy after you confirm.
- **Known issue:** `globals_reminder_append.css` is an append file in the root. Merge it into `app/globals.css` and delete it. **[DECISION]**

### 6. Reusable components

Each component has one look. If a screen needs a variant, add a modifier class, not a new component.

| Component | Rules |
|---|---|
| **Button** | Primary (brand fill), Secondary (white + border), Danger (red), Ghost/link. One primary per view. Min height 40 px on touch, 44 px on the website. Disabled = reduced opacity + `not-allowed` cursor + a visible reason nearby. Loading = label changes ("Saving…") and button disabled. |
| **Input / Select / Textarea** | Label above, 8 px radius, `--cl-line-strong` border, focus ring = brand outline. Errors: red border + message under the field. Required fields marked with `*`. |
| **Card** | Surface background, `--cl-line` border, 12 px radius, shared shadow, 16 px padding (12 px on phone). |
| **Badge / pill** | Rounded, small text, color + text for status (e.g. Active, Pending, Rejected, Expired). |
| **Table** | Sticky header optional, muted header text, row hover, selected row = `--cl-brand-soft`. On ≤767 px tables scroll inside their own container; for long lists with many columns use **cards** instead. |
| **Tabs** | Horizontal, scrollable on phone, active tab has brand color + underline. |
| **Modal** | Centered with backdrop on desktop; **full-screen or bottom sheet on phone**. Title, content, sticky footer actions. Esc and backdrop close unless unsaved changes exist. |
| **Filter panel** | Opens above the list on desktop; full-screen on phone; applied filters show as chips. |
| **Banner** | Full-width strip for follow-up alerts, update available, incoming call. Dismissible unless it needs action. |
| **Toast** | Short success/error confirmation, auto-hide, never the only place an error appears. |
| **Empty state** | Icon or simple graphic, one sentence, one action button. |
| **Skeleton / spinner** | Skeleton for lists and tables; inline spinner for buttons. |
| **Confirm dialog** | Required for delete, disable tenant, end seat block, unlink phone. States what will happen and whether it can be undone. |

### 7. Navigation and forms

**Navigation**
- `PortalHeader` shows the top bar and tabs. Tabs shown depend on role and permissions (server rules remain the authority).
- Super admin / NOC use `TenantScopeBar` to pick a company; the selected company is always visible.
- Campaign detail uses inner tabs: Prospects, Pending Calls, Members, Settings, WhatsApp.
- On phones, primary tabs scroll horizontally; do not hide the active tab off-screen.
- Back action always returns to the previous list with filters preserved.

**Forms**
- One column on phone, two on desktop for long forms.
- Validate on submit and on blur; show all errors together at the top (summary) and under each field.
- Never clear what the user typed after an error.
- Save buttons stay reachable (sticky footer in modals).
- Phone fields accept +91 and 10-digit input and normalise (`lib/phoneIndia.js`).
- Dates and times shown in the user's local time, format `DD MMM YYYY`, 12-hour time.
- Currency: `₹` with Indian grouping (e.g. `₹1,25,000`).

### 8. Loading, empty and error states

| State | Standard |
|---|---|
| **Loading** | Skeleton rows/cards. Spinner inside buttons. Never a blank panel. Keep layout height stable to avoid jumps. |
| **Empty** | Explain why it is empty and give the next action. Example: "No follow-ups today. Schedule one from a call." |
| **Error** | Plain message + **Retry**. Do not show raw API errors, SQL or stack traces. Keep entered data. |
| **Forbidden** | "You don't have access to this. Ask your admin." — no broken screen. |
| **Offline / slow** | Short banner "Connection lost — retrying". Actions that need network are disabled with a reason. |
| **Success** | Toast or inline confirmation. |
| **Disabled** | Show why (trial ended, no seat, missing permission). |

### 9. Interactions and animations

- Keep motion minimal: 150–200 ms fades/slides for drawers, modals and toasts.
- No animation on data tables or on every list item.
- `prefers-reduced-motion` is already honoured in `globals.css` (animations/transitions near-zero). Do not remove it.
- Incoming call banner may pulse subtly; it must also be visible without motion.
- Heavy modals are **lazy-loaded**; long lists are **memoised** (performance stage).

### 10. Responsive behavior

- Test at **360, 390, 768, 1024, 1440 px**.
- No horizontal page scroll at any width. Only tables and code blocks scroll inside their own container.
- Touch targets: **≥ 40 px** on coarse pointers (already enforced in CSS).
- The Android app is a WebView of the same portal; design must work inside it, including safe areas and the on-screen keyboard (sticky footers must not be hidden by the keyboard).
- Phone call screens show: lead name, phone, call button, disposition, notes, follow-up — in that order.

### 11. Accessibility requirements

- Visible focus ring on every interactive element (`:focus-visible` brand outline already global; never remove it).
- All form fields have a real `<label>` or `aria-label`.
- Buttons that only show an icon need `aria-label`.
- Modals: focus moves in, stays inside, returns on close; `role="dialog"` and `aria-modal`.
- Status is never color-only.
- Minimum body text 14 px; allow browser zoom up to 200% without layout break.
- Tables use proper `<th>` headers; card layouts keep reading order.
- Error messages are associated with fields (`aria-describedby`).
- Target: **WCAG 2.1 AA** for the portal; best effort for the website. **[ASSUMPTION]**

### 12. Page-level layout guidance

| Screen | Layout |
|---|---|
| **Login / Signup / Reset** | Single centered card, one primary button, clear error line. |
| **Campaigns** | Card grid (1/2/3 cols) with name, counts, status badge, actions menu. |
| **Campaign → Prospects** | Toolbar (search, filter panel, upload, add) + table; cards on phone. Bulk actions bar appears on selection. |
| **Pending Calls / Dialer** | Left: queue list. Right: active call card (desktop). Phone: queue → tap → full-screen call card. |
| **Active call card** | Header with lead identity and timer; action row (call, SMS, WhatsApp, email); form fields; disposition; follow-up picker; Save & Next. |
| **Follow-ups** | Grouped by Overdue / Today / Upcoming, each row has quick call action. |
| **Reports** | Filters on top, KPI cards, charts, then tables; export buttons gated by permission. Charts must have a text/table alternative. |
| **Team & Licenses** | Seat usage summary card, users table/cards, add-user modal. |
| **Tenants (super admin)** | Searchable table; row actions: view, seats, enable/disable. |
| **Transactions / Payments** | Summary, table with date, tenant name (not code), amount, status; receipt actions. |
| **Account Setup** | Left tabs (desktop) / top scroll tabs (phone); one section per tab, each saved independently. |
| **Profile** | Simple form card. |
| **Public website** | Separate design in `site.css`: hero, feature sections, pricing calculator, download. Not part of portal rules. |

### 13. Do-nots

- No new colors, fonts or icon sets without approval.
- No inline layout styles in new or edited components.
- No custom one-off buttons or modals; reuse shared classes.
- No generic template-style hero gradients, glassmorphism or decorative illustrations inside the portal.
- No hiding information on phone that agents need to make a call.

---

## Security

### Reporting a vulnerability

Please do not open a public issue. Email the CallLead team at the security contact listed on https://www.calllead.in
with the steps to reproduce, the page or API route involved, and what you could access. We acknowledge reports
within 3 working days and will tell you when a fix is released.

### How the application protects data

- Every API route verifies the signed-in user on the server and scopes data to that user's company (tenant).
- Secrets (Supabase secret key, Brevo, Firebase, cron and webhook secrets) live only in server environment
  variables. Only the Supabase publishable key reaches the browser.
- Row Level Security is enabled on every database table; browser access is limited to the tables that have policies.
- Security headers and a Content-Security-Policy are set in `next.config.js`; `proxy.js` enforces HTTPS,
  blocks cross-site API calls and oversized requests.
- Rate limits (`lib/rateLimit.js`) protect signup, coupon checks, uploads and the public chat.
- Database error details are logged on the server and never returned to the browser (`lib/apiError.js`).

### Known gaps (code review, 25 December 2026)
| Priority | Gap |
|---|---|
| 1 | `hide_phone_numbers` is not enforced by `/api/leads` or direct `leads` reads |
| 1 | Confirm the database lockdown on the live project (`supabase/check_lockdown.sql`) |
| 1 | Webhook secrets are global, not per company |
| 2 | Shared ingest secret accepted unless `CAMPAIGN_INGEST_ALLOW_SHARED=false` |
| 2 | `auth/password` and `coupons/validate` return raw error messages |
| 2 | `download_data` is checked mainly in the browser |
| 3 | No automated tests; `next lint` no longer exists in Next.js 16 |

### For developers

- Never commit `.env*`, keystores, service-account files or keys. If a secret is ever committed, rotate it
  immediately; deleting it from the file does not remove it from Git history.
- New tables: enable RLS in the same migration and add policies only for tables the browser reads directly.
- New API routes: authenticate with `getCallerProfile`, check the role, scope to the caller's tenant, validate
  input lengths and types, and return errors through `safeMsg`.

---

## SEO action plan

### P0 (days 1-7)
- Run `npm run build`, then deploy.
- In Vercel, set NEXT_PUBLIC_APP_URL=https://www.calllead.in and redirect calllead.in to www (308).
- Verify the site in Google Search Console (GOOGLE_SITE_VERIFICATION) and Bing (BING_SITE_VERIFICATION).
- Submit /sitemap.xml. Run Rich Results Test and PageSpeed Insights (mobile and desktop).

### P1 (days 8-30): new pages, each with its own real content
| URL | H1 / title | Meta description | Link from |
|---|---|---|---|
| /telecalling-crm-india | Telecalling CRM for Indian sales teams | Manage leads, calls, follow-ups and reports for your Indian sales team with CallLead. | Home, footer |
| /call-log-sync-crm | CRM with Android call log sync | See how CallLead adds phone calls to the right lead, and which permissions it needs. | Features, download |
| /lead-distribution-software | Lead queue distribution software | Split leads into campaigns and assign them to telecallers from one screen. | Features |
| /whatsapp-sms-crm | CRM to send WhatsApp and SMS from your phone | Send templated WhatsApp, SMS and email from the agent's phone without a paid gateway. | Home, features |
| /follow-up-reminder-software | Follow-up reminder software for sales | Set callback dates, get alerts and keep every lead's history in one place. | Use cases |

### P2 (days 31-90)
- List on G2, Capterra and SoftwareSuggest; add IndiaMART or Justdial only if buyers there fit.
- Create a Google Business Profile only if you meet Google's in-person contact rules.
- Publish a call log sync guide and a telecalling ROI calculator. Share them on LinkedIn, Product Hunt and relevant communities.
- Ask real customers for reviews. Do not buy links or reviews.

---

## Account and launch plan

Company: **CallLead Technologies Private Limited** · Product: **CallLead** · Domain: **calllead.in** (bought, no mailbox yet)
Goal: everything (GitHub, Supabase, Vercel, Brevo, Firebase, Play Store) ends up under ONE company email on calllead.in, with no downtime and no data loss.

Golden rule: **move, do not rebuild.** Moving an existing project keeps its data, keys and web address. Creating a new one means re-doing keys, data and settings.
Words used here: "Supabase" = the database/login service, "Vercel" = where the website runs.

---

### Phase 0 — Do now, nothing new to buy (about 1 hour)

| # | Task | Where | Done |
|---|---|---|---|
| 0.1 | Upload the latest project files to GitHub. **Also upload the hidden folder `.github/workflows/android-apk.yml` and `.gitignore`** (they were missed last time; without them new APK builds still publish the old `s2c-crm.apk` name and the site will keep serving the old app). | GitHub | [ ] |
| 0.2 | Delete these old files from GitHub: `lib/s2c-chat.js`, `public/downloads/s2c-crm.apk`, `android-app/app/src/main/res/drawable/ic_launcher_foreground.xml`. Keep `public/downloads/calllead.apk`. | GitHub | [ ] |
| 0.3 | Run `supabase/migrations/20261220_01_logo_places.sql` once. This is what the message "logo options need ... to be run first" is asking for. | Supabase > SQL Editor | [ ] |
| 0.4 | Run `supabase/migrations/20261222_03_chat_no_response.sql` once if you have not (chat "No response" bucket). Safe to repeat. | Supabase > SQL Editor | [ ] |
| 0.5 | Super Admin > Account Setup > Company Details: set Company name to `CallLead Technologies Private Limited`, tick the logo places, **Save**. Fill GSTIN and PAN if you have them. | CRM | [ ] |
| 0.6 | Run `supabase/migrations/20261223_01_rebrand_stored_text.sql` as it is (preview). Read the Messages tab. If it lists the rows you expect, change `do_apply` to `true` and run again. This replaces S2C / Simple To Call / "CallLead Solutions" in saved chat answers, templates and company text. | Supabase > SQL Editor | [ ] |
| 0.7 | Chat answers still saying S2C come from the FAQ rows saved in the database, not from the code. After 0.6, also re-upload `docs/website-chat-faqs.csv` in Account Setup > Chat > FAQ with **"replace all"** (the file is already clean). | CRM | [ ] |
| 0.8 | GitHub > Actions > "Build Android APK" > run. Install the new APK on a test phone. App name, icon and setup screen should say CallLead. | GitHub + phone | [ ] |
| 0.9 | Run the full test (System test guide (below)) on the current Vercel address. Write down what fails; we fix those before moving anything. | all | [ ] |

Stop here until 0.9 passes. Moving accounts while things are broken makes it hard to know what caused a failure.

### Phase 1 — Company mailbox (blocks everything below)

You cannot create the other accounts until a mailbox on calllead.in exists.
1. Pick a mail host: **Google Workspace** (paid, easiest, best delivery) or **Zoho Mail** (free plan available for one domain, a few users). Either asks you to add DNS records (MX, SPF, DKIM) at the place you bought the domain.
2. Create these addresses: `admin@calllead.in` (the owner login for every service), `support@calllead.in`, and `no-reply@calllead.in` (only used as the sender name in mails; it does not need a real inbox).
3. Turn on 2-step verification for `admin@calllead.in` and store the recovery codes safely (paper or password manager). Every account below will be tied to this one mailbox, so losing it locks you out of everything.
4. Test: send and receive one mail to and from a Gmail address.

Use one owner address (`admin@`) for logins, and a separate `support@` for customers. Do not use `no-reply@` to log in anywhere.

### Phase 2 — GitHub

Best: create a **GitHub Organization** (free) named `calllead`, owned by a new GitHub account made with `admin@calllead.in`.
1. Sign up on GitHub with `admin@calllead.in`, verify the mail, turn on 2-step verification.
2. Create the Organization `calllead`.
3. From your old account: repo > Settings > General > **Transfer ownership** > `calllead`. Issues, history and workflows move with it.
4. After the transfer, open the repo > Settings > Secrets and variables > Actions and **check** these exist (re-add if not): secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; variable `CRM_BASE_URL`.
5. **Back up the Android signing key** (`.jks` file and its passwords) in two safe places. If it is lost you can never update the app for existing users.
6. Add your old account as a collaborator for a week, then remove it.

Breaks if skipped: Vercel auto-deploys stop after a transfer until Vercel is reconnected (Phase 4).

### Phase 3 — Supabase (database and login)

Do **not** create a new project. Move the existing one so users, data, keys and the project address stay the same.
1. Create a Supabase account with `admin@calllead.in` and an Organization named `CallLead Technologies`.
2. In the OLD organization: Team > invite `admin@calllead.in` as **Owner**. Accept the invite.
3. Then either (a) transfer the project: Project Settings > General > **Transfer project** to the new organization, or (b) leave it in the old organization and make the new account the only Owner, then remove the Gmail account.
4. Check: the project URL, anon key and service-role key are unchanged. If they are unchanged, nothing in Vercel or the Android app needs changing.
5. Turn on **database backups** (paid plan gives daily backups). Before any big change, take a manual backup: Database > Backups, or `pg_dump`.
6. Authentication > URL Configuration: leave the existing Vercel address in the list when you add calllead.in later (Phase 6).
7. Authentication > Email Templates: replace old S2C / Simple2Call wording with CallLead.
8. Authentication > SMTP Settings: later point it to Brevo with `no-reply@calllead.in` (Phase 5).

### Phase 4 — Vercel (where the website runs)

1. Important: Vercel's free **Hobby** plan is for personal, non-commercial use. A paying-customer product should be on **Pro**. Check the current terms before you launch.
2. Create a Vercel account with `admin@calllead.in` and sign in with the new GitHub account. Create a Team `CallLead Technologies`.
3. Move the project: old Vercel account > Project > Settings > **Transfer Project** to the new team (or Import the repo in the new team and copy the environment variables).
4. Copy the environment variables BEFORE you move anything (Settings > Environment Variables > show/export). Keep them in a password manager. Do not paste them in chat or commit them.
5. Reconnect Git: Settings > Git > connect the `calllead` repo. Push a tiny change and confirm a deploy starts.
6. Check the production address still opens and login works.
7. Vercel Cron: confirm `/api/cron/license-expiry-reminders` still shows under Settings > Cron Jobs.

### Phase 5 — Brevo (email sending)

Prefer changing the login email of the existing Brevo account (profile > change email), so the API key, senders and plan stay. A new Brevo account means a new API key that must be copied into Vercel.
1. Brevo > Senders, Domains: add `calllead.in`; add the DKIM, SPF and DMARC records Brevo shows in your DNS. Wait until it says authenticated.
2. Add the sender `no-reply@calllead.in` (name: CallLead) and verify it.
3. Vercel env: `BREVO_SENDER_NAME=CallLead`, `BREVO_SENDER_EMAIL=no-reply@calllead.in` (and `BREVO_API_KEY` if the account changed). Redeploy.
4. CRM: Super Admin > System check > send the test mail. It should arrive from CallLead, not in spam.
5. Optional: Supabase > Authentication > SMTP Settings > use Brevo SMTP so sign-up and reset mails come from CallLead too.

### Phase 6 — Domain move (Domain move (below))

Only after phases 1 to 5 work. In short: add `calllead.in` and `www` in Vercel, add the DNS records, set `NEXT_PUBLIC_APP_URL=https://calllead.in`, update Supabase Site URL and Redirect URLs, change Company Details website, set GitHub variable `CRM_BASE_URL=https://calllead.in`, build a new APK. **Keep the old `.vercel.app` address alive** until every phone has the new APK.

### Phase 7 — Firebase and Play Store

- Firebase (Android push): add `admin@calllead.in` as Owner of the Firebase project (Project settings > Users and permissions). Do not create a new project: the app's `google-services.json` is tied to package id `com.s2c.crm`, which stays the same on purpose.
- Google Play: a new Play Console developer account costs a one-time fee. For an Organization account Google asks for a D-U-N-S number and your company documents, which can take days. Start this early if you want a Play Store listing; the website APK download works meanwhile.
- The Play Store package id `com.s2c.crm` can never be changed after publishing. Decide now: if the app has never been published and you accept a clean start, we can rename it to `in.calllead.crm` before the first release (tell me; it needs a new Firebase app entry and a fresh install on phones).

### Phase 8 — Final check and clean-up

- [ ] Home page, tab icon and link preview show CallLead Technologies logo
- [ ] Sign up with a fresh email: confirmation mail from CallLead, link opens calllead.in
- [ ] Forgot password mail and link work
- [ ] Payment receipt PDF shows CallLead Technologies Private Limited and the new logo
- [ ] Chat widget on the website answers without any old name
- [ ] New Android APK installs, signs in, syncs call logs, receives push
- [ ] Remove the Gmail account from GitHub, Supabase, Vercel, Brevo and Firebase; keep recovery codes
- [ ] Save a copy of: environment variables, keystore, Supabase backup, DNS records

### What to keep as it is (on purpose)

- Android package id `com.s2c.crm` and the signing key (changing them breaks updates).
- Database values `simple2call` and `smartcall` (technical values, not shown to users).
- Browser storage keys starting with `s2c_` (renaming would sign everybody out).
- The Vercel address `s2c-telecalling-crm.vercel.app` until phase 6 is finished and all phones are updated.

### Order at a glance

0 test everything now → 1 mailbox → 2 GitHub → 3 Supabase → 4 Vercel → 5 Brevo → 6 domain → 7 Firebase / Play → 8 final check.
Do one phase per day, test after each, and never move two services in the same hour.

---

## Domain move

Do this only after the full test on the current Vercel address passes.
Order matters: add the new address first, switch things over second, retire the old address last (or never, see section 6).

### 1. Vercel — add the domain
1. Project > Settings > Domains > Add `calllead.in`. Also add `www.calllead.in` and set it to redirect to `calllead.in`.
2. At the place where you bought the domain, add the DNS records Vercel shows (usually an A record `76.76.21.21` for `calllead.in` and a CNAME for `www`). Wait until Vercel shows "Valid Configuration" (minutes to a few hours).
3. Do NOT set the old `*.vercel.app` address to redirect yet (see section 6).

### 2. Vercel — environment variables (Settings > Environment Variables, Production)
| Variable | New value |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://www.calllead.in` |
| `COMPANY_WEBSITE` | `https://www.calllead.in` (or leave empty) |
| `COMPANY_NAME` | `CallLead Technologies Private Limited` (or leave empty) |
| `BREVO_SENDER_NAME` / `SMTP_FROM_NAME` | `CallLead` |
| `BREVO_SENDER_EMAIL` / `SMTP_FROM` | an address on calllead.in, e.g. `no-reply@calllead.in` (see section 4) |

After changing variables, **Redeploy** (the `NEXT_PUBLIC_` ones are baked in at build time).
Then in the CRM: Account Setup > Company Details > change Website from `https://dialvani.com` to `https://www.calllead.in` and Save.

### 3. Supabase — login addresses (Dashboard > Authentication > URL Configuration)
- Site URL: `https://www.calllead.in`
- Redirect URLs, keep the old one and add: `https://calllead.in/**`, `https://www.calllead.in/**`, `https://s2c-telecalling-crm.vercel.app/**`
- Check Authentication > Email Templates: replace any "the old product name" wording in the confirm-signup and reset-password mails with CallLead.

If this step is missed, sign-up confirmation and password-reset links fail.

### 4. Email sender (Brevo)
1. Brevo > Senders, Domains > add the domain `calllead.in` and add the DKIM and SPF records Brevo shows to your DNS.
2. Add the sender address you chose in section 2 and verify it.
3. In the CRM: Super Admin > system check > send the test email, confirm it arrives and says CallLead.

### 5. Android app
- GitHub > repo > Settings > Secrets and variables > Actions > Variables: `CRM_BASE_URL` = `https://www.calllead.in`, then run the APK workflow.
- Phones that already have the old app are built to talk to the old Vercel address. They keep working only while that address stays alive. Ask users to install the new APK.
- The in-app address check in the app uses the build address, so a new APK is required for the new domain.

### 6. Old Vercel address
Keep `s2c-telecalling-crm.vercel.app` running (do not disable or blanket-redirect it) until every phone has the new APK, because installed apps call it directly and a redirect can break their background call sync. Browser users can be told to use calllead.in.

### 7. Final test on calllead.in
- Home page shows the CallLead logo, tab icon and link preview.
- Sign up with a fresh email: confirmation mail arrives from CallLead and its link opens calllead.in.
- Sign in, "Forgot password" mail and link work.
- Payment screen QR / receipt PDF shows CallLead and calllead.in.
- Website chat widget (if used) still loads and connects.
- Android: new APK signs in and call log sync works.

### 8. Code switched for this move
- Signup email fallback address and Android build default now `https://www.calllead.in`.
- `supabase/config.toml` (local config only) lists the new addresses. The hosted project is set in the dashboard (section 3).

---

## Rebrand plan

Product: **CallLead** · Company: **CallLead Technologies Private Limited** · Domain: **calllead.in**
Old names to retire: S2C, Simple2Call / Simple To Call, SmartCall, "Telecalling CRM" as a brand.

Rule: one step at a time, each step is small, can be deployed alone, and can be rolled back alone.
All new brand values live in `lib/brand.js`; later steps import from there instead of typing names.

| Step | What | Risk | Status |
|---|---|---|---|
| 1 | Logo files + `lib/brand.js` + logo on/off per place (website, app, receipts) | Low | DONE |
| 2 | Website text: header/footer name, page titles, descriptions, SEO, Open Graph image, FAQ, Terms, Privacy, Contact, Pricing, Download | Low | DONE |
| 3 | Favicon, PWA manifest (name, icons), Open Graph image, apple-touch icon | Low | DONE |
| 4 | Portal text after sign-in: portal title, help guide, "SmartCall Dialer Console", chat notifier title, system-check email | Low | DONE |
| 5 | Receipts and emails: default company name (now "Simple2call"), signup/licence-reminder emails, UPI note (`S2C 5 users 3m`), sample receipt | Medium (money paperwork) | DONE (also covers chat FAQ file and the default message variable from step 6) |
| 6 | Re-scan for anything still showing old names: downloaded file names (`S2C-...csv` now `CallLead-...csv`), doc titles | Low | DONE |
| 7 | Domain move: `NEXT_PUBLIC_APP_URL=https://calllead.in`, Vercel domain, redirect old `*.vercel.app`, Supabase auth redirect URLs, Brevo/email sender, Android `CRM_BASE_URL` | Medium (login can break if auth URLs are missed) | Code DONE; follow Domain move (below) when your tests pass |
| 8 | Chat widget script `public/s2c-chat.js` -> `calllead-chat.js`. The old file stays as a small loader so websites that already embed it keep working. New chat keys start with `cl_` (old `s2c_` keys still work). | Medium | DONE |
| 9 | Android app: app name "CallLead", launcher icon, `s2c-crm.apk` -> `calllead.apk` (old link redirects), WebView user agent `CallLeadApp/` and JS bridge `CallLeadApp` (website still accepts the old `S2CApp`). Package id and signing key unchanged. Needs a new APK build to take effect. | High | Code DONE; build a new APK |
| 10 | Internal names: `CALLLEAD_WEBHOOK_SECRET` (old names still read), CSS prefix `s2c-` -> `cl-`, package name, docs. Left on purpose: localStorage keys `s2c_*` (renaming signs everyone out), device token prefix `s2cd_`, database values `simple2call` / `smartcall`, Android package id and on-device storage names. | Low value, do last | DONE (see notes) |

### Decisions needed before the risky steps
- **Android package id `com.s2c.crm`**: changing it makes Android treat it as a different app (users must reinstall, Play Store listing cannot be moved). Recommend keeping the package id and changing only the visible app name and icon, unless the app is not published yet.
- **Signing key `s2c-release.jks`**: keep as is. Renaming the file is fine; changing the key is not.
- **Old website addresses and embedded chat script**: keep working for a while after the move (redirects).
- **GSTIN and PAN** are still empty in Company Details; add them before step 5 so receipts print correctly.

### Step 1 — what changed
- Logos in `public/brand/`: `calllead-logo.png` (colour, horizontal), `calllead-logo-mono.png` (black, with "Pvt. Ltd."), `calllead-mark.png` (symbol), `calllead-icon-192.png` / `-512.png` (app icon tile).
- `lib/brand.js`: brand names, logo paths, list of logo places.
- Super Admin > Account Setup > Company Details: new "Logo" section with three tick boxes: Website, App / portal, Payment receipts. Saved with Save Company Details.
- Website header and footer, CRM header after sign-in, HTML receipt and PDF receipt show the logo when ticked; when unticked they show the old text.
- Database: run `supabase/migrations/20261220_01_logo_places.sql` once in Supabase. Until then everything shows the logo and the tick boxes cannot be saved (company details still save).
- `lib/brandLogoPdf.js` holds the receipt logo as embedded data. Regenerate it if the logo changes.

### Known limits of the Gemini logos
They are raster (PNG/JPG), so they get soft when printed large. For stationery, signboards or the Play Store, ask for an SVG or a 2000px+ version. The "Pvt. Ltd." mono version is the one meant for invoices; step 5 can switch receipts to it.

### Company renamed (20 Dec 2026)
Legal name is now **CallLead Technologies Private Limited** (was "CallLead Solutions Private Limited", which is already taken). Updated: `lib/brand.js`, logos in `public/brand/` (colour and mono now say TECHNOLOGIES), Open Graph image, embedded receipt logo `lib/brandLogoPdf.js`, `sample-receipt.pdf`, tenant-name fallbacks, docs. Saved company details in the database are updated by `supabase/migrations/20261223_01_rebrand_stored_text.sql` or by editing Company Details in the CRM.

---

## Android app setup

1. **Database** - Supabase > SQL Editor: run `supabase/schema.sql` once on a new project, then `supabase/migrations/20261217_phase3_realtime.sql`
   (turns on Realtime for `incoming_call_events`, used by the laptop's live incoming-call pop-up).
2. **Deploy website/API** - push this repo; Vercel redeploys. CRM sign-in is now `/portal`.
3. **Create your signing key (one time) and build the APK** - release builds now REQUIRE your own key. A debug-signed APK is what
   Play Protect and banking/UPI apps treat as untrusted.
   ```
   keytool -genkeypair -v -storetype PKCS12 -keystore calllead-release.jks -alias calllead -keyalg RSA -keysize 2048 -validity 10000
   base64 -w0 calllead-release.jks      # macOS: base64 -i calllead-release.jks
   ```
   GitHub > Settings > Secrets and variables > Actions:
   - Secrets: `ANDROID_KEYSTORE_BASE64` (output above), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`calllead`), `ANDROID_KEY_PASSWORD`
   - Variable: `CRM_BASE_URL` = `https://www.calllead.in` (must be https; use the old Vercel address only while testing before the domain is live)

   Then Actions > "Build Android APK" > Run workflow. The build fails if the key is missing, if the APK ends up debug-signed, or if a
   risky permission (overlay, accessibility, install-packages, all-packages) is present. R8 shrinking is on and `debuggable` is off.
   **Back up the `.jks` file and passwords and keep the same key forever** - phones refuse updates signed with a different key.
   Never commit the `.jks` (it is in `.gitignore`).
   For a throw-away test build without a key: run the workflow with "allow_debug_signing" ticked (not published to the website).
4. **Publish for download** - copy the APK to `public/downloads/calllead.apk`, set Vercel env `NEXT_PUBLIC_ANDROID_APK_READY=true`, redeploy.
5. **Website details** - company name, email, phone and address come from the company details saved by the Super Admin (no env vars); edit prices in `app/(site)/pricing/page.js`. Have a lawyer review privacy/terms pages.
6. **New domain later (config only, no code changes)** - Vercel > Domains, set `NEXT_PUBLIC_APP_URL=https://yourdomain.com`
   (`NEXT_PUBLIC_SITE_URL` still works), change GitHub variable `CRM_BASE_URL`, re-run the Android build. The address is read from one
   place per side: `lib/siteConfig.js` (web) and `defaultApiBaseUrl` / `-PapiBaseUrl` in `android-app/app/build.gradle.kts` (Android,
   exposed as `BuildConfig.API_BASE_URL`). All traffic is HTTPS only (cleartext disabled in the manifest and network security config).

### What the app does
- **Call log sync** - calls with numbers that exist in your CRM (and that the agent may see) are added to the lead's call history,
  marked **Android App**, with direction (Inbound / Outbound) and outcome (Outgoing Connected, Outgoing Not Connected,
  Incoming Connected, Incoming Missed). Numbers that are not CRM leads are ignored and never stored. In the portal these calls carry badges (**Android App**, Incoming / Outgoing, Connected / Missed) in Prospect History, Pending Calls history and the Call Logs report.
- **Live incoming-call pop-up** - when a CRM customer rings the agent's phone, a card appears on the agent's laptop
  (customer, campaign, phone - masked when the campaign hides numbers) with **Open Lead Workspace**. It disappears when the call ends,
  is missed or is dismissed.
- **Laptop-to-mobile handoff** - Call, SMS, WhatsApp and Email on the laptop can send an alert to the agent's own phone
  (`POST /api/device-actions`) to finish the action there. WhatsApp and Email can also continue on the laptop.
  Tapping **Call now** on the phone opens the phone's dialer with the number filled in (no permission needed); the call is still
  tracked so its result syncs back. Alerts arrive while the app is open; a locked phone or closed app needs push notifications (not built yet).
- **Stays signed in while you work on the laptop** - the phone's 15-minute inactivity timer counts activity on the laptop session too.
  Opening the app again on the same phone resumes its session instead of signing it out.
- **No recordings** - the app never records audio and never asks for a recordings folder. The setup screen appears once and only asks
  for calling, call log and call state.
- **Two sessions at once** - an agent can stay signed in on one laptop and one phone together. A second laptop login signs out the
  first laptop; a second phone login signs out the first phone. The header shows **Mobile Online** while the phone is active.

### How call sync works
1. The agent signs in to the CRM inside the app. The app links this phone to that user (`/api/mobile/device`) and keeps a private,
   revocable **device token** encrypted in the Android Keystore.
2. When a call ends the phone tells the app (READ_PHONE_STATE) and a background WorkManager job reads the call log entry and sends it to
   `/api/mobile/call-sync`. The server ignores numbers that are not visible CRM leads.
3. If the phone is offline or something fails, the job retries by itself and again every 30 minutes. Nothing is lost.
4. Duplicates are prevented per agent and Android call id; a re-sync never overwrites a disposition the agent already set.
Agents see their own calls; supervisors / team leaders see their reporting team; admins see the whole company.

### Real-world limits (important)
- **Google Play**: READ_CALL_LOG is a restricted permission - Play only approves it for specific uses so a CRM app may be rejected.
  Distribute by website APK, or apply via Play Console's permissions declaration.
- The app can show or send an alert only while the phone has internet and the app is allowed to run in the background.
- Laws on calling and messaging differ by country; your customers must follow them.

### iPhone
Apple does not allow any app to read the call log (no permission exists for it, even on the App Store).
iPhone users use the CRM in Safari/"Add to Home Screen" (manifest is included). A native iOS app would only be a wrapper
(and the App Store may reject thin web wrappers).

---

## Testing and Play Store

Nothing below has been run for you yet. Tick each box on a real phone and laptop before you publish.

### A. One-time setup
- [ ] `supabase/schema.sql` and `supabase/migrations/20261217_phase3_realtime.sql` run on the production database.
- [ ] Website deployed on Vercel and the latest build is green.
- [ ] Android APK built from the latest code (new version number) with your release key, installed over the old one.

### B. Sign-in and sessions
- [ ] Sign in on the laptop and on the phone (inside the CallLead app) with the same agent. Both stay signed in.
- [ ] Laptop header shows **Mobile Online** within about a minute of opening the app.
- [ ] Log out on the phone: the laptop stays signed in. Log out on the laptop: the phone stays signed in.
- [ ] Open WhatsApp from an alert and come back: the phone is NOT logged out.
- [ ] Work on the laptop for 20+ minutes without touching the phone: the phone is still signed in and still gets alerts.
- [ ] Leave both devices idle for 15+ minutes: both sign out. Signing in again works.
- [ ] A second phone logging in as the same agent signs out the first phone (and only the phone).

### C. Laptop to phone
- [ ] Call from Prospects, Dialer and Pending Calls: alert card on the phone, **Call now** opens the dialer with the number.
- [ ] SMS, WhatsApp and Email: card on the phone, tap opens the right app with the message filled in.
- [ ] Campaign with hidden phone numbers: laptop never shows the number, phone still dials it.
- [ ] Phone offline: buttons behave as before on the laptop.
- [ ] An alert older than 2 minutes is dropped (expected).

### D. Phone to laptop
- [ ] A CRM customer rings the phone: pop-up on the laptop, closes when the call is answered, ends or is missed.
- [ ] A number that is not a CRM lead: nothing appears and nothing is stored.
- [ ] After a call, the call history on the laptop updates by itself within a few minutes (outgoing, incoming, missed).
- [ ] History rows and the Call Logs report show the badges: Android App, Incoming or Outgoing, Connected / Missed.
- [ ] Open the app with no internet, make a call, come back online: the call syncs later (Call sync screen shows it).

### E. Permissions and install
- [ ] First launch asks for the three permissions once. Closing and reopening the app does not ask again.
- [ ] Denying a permission does not crash the app; the Setup screen explains what to turn on.
- [ ] Phones to try: one Samsung, one Xiaomi/Redmi or Vivo/Oppo (aggressive battery savers), one Pixel or Motorola. Set the app to
      "Unrestricted" battery use so syncing keeps running.
- [ ] Android 10, 12 and 14 or newer.

### F. Security
- [ ] An agent only sees their own calls; a supervisor sees their team; an admin sees the company (try each role).
- [ ] A user from company A can never see company B's leads, alerts or calls.
- [ ] Revoking a phone (mobile_devices.revoked_at) stops its sync.

### G. Play Store
- [ ] READ_CALL_LOG and READ_PHONE_STATE are restricted permissions. In Play Console complete the **Permissions Declaration Form** and
      explain that the app is a CRM dialer that logs calls with the user's own CRM customers. Expect a review; approval is not guaranteed.
      If Play refuses, keep distributing the APK from your website.
- [ ] Privacy policy page is live (`/privacy`) and says: call log numbers and durations of CRM customers are uploaded, nothing else is
      read, audio is never recorded. Add the same link in Play Console.
- [ ] Data safety form: collects call logs and phone numbers, encrypted in transit, deletable on request.
- [ ] Release signing key backed up. Same key for every update.
- [ ] Target SDK meets the current Play requirement (check `android-app/app/build.gradle.kts`).
- [ ] Test with an internal testing track before production.

### H. Not built yet
- Push notifications (Firebase) so alerts reach a locked phone or a closed app. Needs a Firebase project, `google-services.json` and a
  server key; the session table already has an `fcm_token` column.

---

## System test guide

Run these after every deployment. Start with the System check page: it tests most things in one click.

### 1. One-click check (settings, database, email, push)
1. Sign in at `/portal` as the super admin.
2. Open `/system-check` and press **Run checks**.
3. Everything should show OK. CHECK means an optional setting is missing (see below). FAIL needs fixing.
   - Database: every table answers, with its row count and speed. A slow table (over about 1000 ms) is worth a look.
   - Email: Brevo account is reachable and your sender address is verified in Brevo. No email is sent by this check.
4. Type your own email and press **Send test email**. It should arrive within a minute (check spam).

What a CHECK or FAIL usually means:
- `CRON_SECRET` not set: the daily licence reminder never runs.
- `FIREBASE_*` not set: Android alerts do not send.
- `WEBHOOK_SECRET` not set: the call webhook refuses requests.
- Sender "not a sender in Brevo": Brevo rejects every email until that address is added and verified in Brevo -> Senders.

### 2. Email in real use
- Signup a new test company with an email you own: the verification email must arrive.
- Super admin -> Billing / licence reminders: send one reminder to a test company with your email.

### 3. Lead API (replace the capitals)
Campaign key = a fingerprint of the campaign id made with `CAMPAIGN_INGEST_SECRET`. Create it on any computer with Node:
`node -e "console.log(require('crypto').createHmac('sha256',process.argv[1]).update(process.argv[2].toLowerCase()).digest('hex'))" YOUR_INGEST_SECRET CAMPAIGN_ID`

Then:
```
curl -X POST "https://YOUR-APP/api/campaigns/CAMPAIGN_ID/ingest" \
  -H "Content-Type: application/json" -H "x-ingest-key: CAMPAIGN_KEY" \
  -d '{"leads":[{"name":"API Test One","phone":"9876500001","source":"api-test"},{"name":"API Test Two","phone":"9876500002","source":"api-test"}]}'
```
Expected: a success answer with the number of leads added, and both leads visible in the campaign. A wrong key must return 401.

### 4. Lead CSV upload (sample file, save as leads_sample.csv)
```
name,phone,email,source
Test Lead One,9876500011,one@example.com,csv-test
Test Lead Two,9876500012,two@example.com,csv-test
Test Lead Three,9876500013,,csv-test
```
Campaign -> Prospects -> upload. Expect 3 added; upload again and expect duplicates to be handled, not doubled.

### 5. Website chat
Save as chat_test.html, replace APP and KEY (key is in Account Setup -> Chat), open it in a browser:
```
<!doctype html><html><body><h1>Chat test</h1>
<script src="https://APP/calllead-chat.js" data-key="KEY" async></script></body></html>
```
- Type: hi, hello, thanks, "kitna price hai", "pay", "demo" -> friendly answers, typing suggestions and related questions.
- Type something unrelated -> example questions appear.
- Talk to an agent with a new 10-digit number -> the lead appears in Website Chat with origin "Website Chat".
- Same number again -> still one lead. Wrong website in "allowed websites" -> chat button disappears.

### 6. Daily licence reminder (careful: it sends REAL reminder emails to companies that are due)
`curl -H "Authorization: Bearer YOUR_CRON_SECRET" https://YOUR-APP/api/cron/license-expiry-reminders`
Without the header it must answer 401.

### 7. Phone and laptop
Use section B and C of Testing and Play Store (below): sign in on both, call/SMS/WhatsApp alerts from laptop to phone, idle logout.

### 8. After changing a NEXT_PUBLIC_ setting
Those values are baked in when the site is built. Redeploy after changing them, then run the System check again.

---

## Website chat setup

### Agents do not see the chat switch (fix, 21 Dec 2026)
A person can take chats only when their role is allowed AND they are added to the chat campaign. Account Setup -> Chat -> "Agents for chat" now lists every user with an allowed role who is not added yet, with "Add" and "Add all" buttons (and "Remove" for people already added). When chat is switched on for the first time, everybody with an allowed role is added automatically. After adding, the person refreshes the portal (or signs in again) and sees "Available for chat" in the header and the Chat tab. Tenant admin and admin roles are not in the default role list: tick "Managers" or add the role if they should take chats too.

### Contact page and footer details
They show the company details saved by the Super Admin (Account Setup -> Company Details), the same ones printed on receipts. If a field is empty there, the COMPANY_* variables are used. Changes appear within 5 minutes, or at once after saving.

---

## Website chat project plan

Keep this file in the repo. If a chat with Claude runs out, start a new chat, attach the repo zip, and paste the
"Continue prompt" at the bottom. Everything needed to carry on is below.

### Working rules (always)
- One step per message. Do not break existing features; add only new code. Edit existing files only where a step says so.
- Each step: a zip with ONLY new or changed files (same paths as the repo). Any database change is ONE SQL block in `supabase/migrations/`, run in Supabase before copying files.
- After each step: a short "please test" list. Stop at any step with something that works.
- Generic for every tenant: no code specific to our own website. Our own site is just another tenant that pastes the script tag.
- Free plan limits: no per-minute Vercel cron; Supabase pg_cron or check-on-poll instead.

### How it works today (Steps 1 to 4 done)
- Tenant admin: Account Setup -> Chat tab. Turn chat ON (creates the "Website Chat" campaign and starter FAQs), set bot name, greeting, colour, allowed websites, manage FAQs, copy the script tag.
- The tenant's `public_key` (`cl_...`) is created once and never changes. The tenant pastes
  `<script src="https://APP/calllead-chat.js" data-key="KEY" async></script>` on their website once.
- Visitor: bot answers FAQs (keyword matching, no AI), small talk (hi, thanks, bye, Hinglish), typing suggestions (up to 3 matching questions), related questions after every answer. "Talk to an agent" asks name, phone, email, creates the lead (lead_origin `chat`, source `website_chat`, in the chat campaign; same phone reuses the lead) and a conversation (status `waiting`). The widget then polls for agent messages every 3 s.
- Visitors never touch the database: all public routes use the service key, check the public key, the tenant's allowed websites (own host always allowed), and rate limits (database counted, memory for typing suggestions). The visitor's private token is stored only as a SHA-256 hash.

### Database (Supabase)
- `chat_settings` (per tenant): enabled, public_key, project_id (chat campaign), bot_name, greeting, theme_color, allowed_domains, ask_email, no_agent_message.
- `chat_faqs`: tenant_id, question, answer, keywords, is_active, sort_order (max 500 per tenant).
- `chat_conversations`: tenant_id, project_id, lead_id, status (waiting | active | ended), visitor_token_hash, visitor_token (holds the hash; older column), visitor_name/phone/email, source_url, created_at, updated_at. The Step 1 table had extra required columns; migration `20261221_02` makes unknown ones optional.
- `chat_messages`: tenant_id, conversation_id, sender_type (visitor | agent | system | bot), sender_id, body, created_at.
- `chat_rate_events`: rate_key, created_at (rate limiter).
- Migrations: `20261220_01_chat_foundation.sql` (Step 1, run by hand), `20261221_01_chat_public.sql`, `20261221_02_chat_conversation_fix.sql`.

### Files by step
- Step 1: chat settings API `app/api/chat/settings/route.js`, `lib/chatAuth.server.js`, `app/components/account-setup/ChatSettingsTab.jsx`.
- Step 2: `app/api/chat/faqs/route.js`, `app/components/account-setup/ChatFaqSection.jsx`, `lib/chatFaq.js` (matcher, CSV reader, STARTER_FAQS, typing suggestions, related questions).
- Step 3: `lib/chatPublic.server.js`, `app/api/chat/public/{config,ask,start,status,suggest}/route.js`, `public/calllead-chat.js` (widget, Shadow DOM), `app/embed/chat/page.js`, header block in `next.config.js`.
- Step 4 (generic): `lib/chatSmallTalk.js`, starter FAQs seeded when chat is first switched on, example and related question chips.

### Facts about the existing app (needed for Steps 5 to 9)
- Portal tabs are chosen per role in `app/portal/page.js` (role -> tab list). `PortalHeader.jsx` renders the tab strip.
- Login sessions: `app/api/auth/session/route.js` (actions login, validate, heartbeat, logout), table `user_session_logs` (status active, device_type web or mobile, last_seen_at). The portal sends a heartbeat but SKIPS it while the browser tab is hidden; agents with chat on need their own ping that runs in a hidden tab.
- Idle rule: `lib/sessionIdle.js` (15 minutes).
- Campaign membership: table `campaign_members` (project_id, user_id, member_role), API `app/api/campaigns/members/route.js`.
- Roles: tenant_admin, admin, manager, supervisor, team_leader/team_lead, agent. Hierarchy helpers in `lib/hierarchy.js` (`reports_to`).
- Push: `lib/fcmPush.js`, `app/api/mobile/incoming-call/route.js`, `app/components/IncomingCallBanner.jsx`.
- Cron example: `app/api/cron/license-expiry-reminders/route.js`, `vercel.json`.
- Calls and lead history: `app/api/calls/route.js`, `lib/callClassification.js`, `app/components/prospects/ProspectCallWorkspace.jsx`.

### Status (update this table after every step)
| Step | What | State |
|---|---|---|
| 1 | Database and chat settings | Done and deployed |
| 2 | FAQ management (CSV upload, test box) | Done and deployed |
| 3 | Public bot and embeddable widget | Done and deployed |
| 4 | Generic polish: starter FAQs, small talk, typing suggestions, related questions, save-error fix | Built (`chat-step4b-fixes.zip`); waiting for deploy (Vercel limit, 19 Dec 2026) |
| - | System check page `/system-check` and System test guide (below) | Built, deployed, working |
| 5 | Agent availability and distribution | Done and tested (20 Dec 2026) |
| 5a | Fix: "Talk to an agent" button hidden by an old saved chat; repeat chats from the same phone replace the old open one | Done |
| 6 | Agent chat inbox and two-way messages (6A and 6B built together, fast polling instead of Realtime) | Done and working (live two-way messages confirmed 20 Dec 2026; fixes 8b to 8g) |
| 7 | Notifications | Built; bell and list working; sound, desktop alert and Android push still to be tested |
| 8 | Reply timeout, reassignment, supervisor view, reports | Built; list, End chat and timeout working after fixes 8b to 8g; supervisor all-chats view and chat report still to be tested |
| 9 | Chats in lead history ("Chat communication" with transcript) | Built (`chat-step9.zip`); no SQL; waiting for owner testing. Chats are read from `chat_conversations` and `chat_messages`; nothing is written to `call_logs` (its strict call checks would pollute call reports) |
| 9b | Chat buckets (Active / No response / Closed), agent folders for supervisors, hierarchy-based visibility, extended chat report, no-response chats continue as a new linked chat | Built (`chat-step9b.zip`); needs ONE SQL: `supabase/migrations/20261222_03_chat_no_response.sql`; waiting for owner testing |
| 10 | Our own website as a chat tenant (10-chat): ready FAQ file `docs/website-chat-faqs.csv` (164 questions), `SiteChatWidget` in `app/(site)/layout.js` switched on by env `NEXT_PUBLIC_SITE_CHAT_KEY`, setup guide Website chat setup (below) | Built (`chat-step10.zip`); no SQL; waiting for owner setup and test |
| 10A | Website content: new home page (feature explorer, chat section, calculator, FAQ), features with Chat, use-cases, FAQ page; contact details read from Super Admin company details (no env vars); chat key env `NEXT_PUBLIC_SITE_CHAT_KEY` | Built (`chat-step10a.zip`); waiting for owner test. Screenshots still to add |
| 10B | SEO and structured data | Pending |
Pending: 6 steps, 8 deliveries if 6 and 10 are split. Setting reminders: `WEBHOOK_SECRET` not set yet (call webhook not in use).

### STEP 5 plan: agent availability and distribution
Goal: the system decides which agent gets a new chat and records it. No chat screen yet (Step 6). Ends with: agents can switch "Available for chat", the admin sees who is available, and a new website chat gets an assigned agent.

#### Rules
An agent can receive a chat only when ALL are true:
1. Role is allowed. Default: agent, team_leader, team_lead, supervisor (tenant admin can change).
2. Active member of the tenant's chat campaign (`campaign_members`, project = `chat_settings.project_id`).
3. Profile is active (`profiles.is_active`) and has a not-logged-out web session (`user_session_logs`, device_type web, status active).
4. Switched "Available for chat" ON.
5. Chat ping received in the last 120 seconds (proves the browser is open, even in a background tab; the normal heartbeat skips hidden tabs).
6. Open chats (status waiting-for-reply or active, assigned to them) below the limit (default 3).
Pick: fewest open chats, tie -> assigned longest ago. Done in ONE SQL function with a per-tenant advisory lock, so two chats started at the same moment never pick the same slot.
The chat ping does NOT refresh the login session, so the 15-minute idle sign-out (`lib/sessionIdle.js`) still works; signing out stops the ping and the agent becomes unavailable within 120 seconds. Logout also sets available = false straight away.

#### Defaults to confirm (change before building if you want different)
max open chats per agent 3; reply limit 60 s (used in Step 8); ping every 30 s, stale after 120 s; availability stays ON across a page refresh but turns OFF at logout or idle sign-out; admin and tenant_admin can see the live list but do not receive chats unless added to the role list.

#### As built
Database `supabase/migrations/20261222_01_chat_agents.sql` (idempotent):
- Uses the EXISTING table `chat_agent_presence` (user_id, tenant_id, is_available, last_seen_at, last_assigned_at). No new table. Real column lists of all chat tables were checked against the owner's database on 19 Dec 2026.
- `chat_settings` + `reply_timeout_seconds` (60), `max_open_chats` (3), `eligible_roles` (agent, team_leader, team_lead, supervisor).
- `chat_conversations` already had assigned_to, assigned_at, last_visitor_message_at, last_agent_message_at, ended_at, ended_by, end_reason, transferred_from, transfer_count. Status values now allowed: waiting, assigned, active, ended, closed, transferred. `chat_messages.sender_type`: visitor, agent, system, bot.
- Function `chat_pick_agent(tenant, project, conversation, exclude)`: locks per company, picks fewest open chats then longest since last chat, records the assignment, status `assigned`. Check-in is "stale" after 120 s (the browser ping runs every 25 s).
Code: `lib/chatRouting.server.js`; `app/api/chat/agent/{availability,ping}/route.js`; `app/api/chat/agents/route.js` (admin live list); `app/components/ChatAvailability.jsx` (header switch, no change needed in `app/portal/page.js`); edits to `PortalHeader.jsx`, `app/api/auth/session/route.js` (web logout switches availability off), `app/api/chat/settings/route.js`, `ChatSettingsTab.jsx` (distribution fields + "Agents for chat" list), `app/api/chat/public/start/route.js` (assigns an agent; visitor is told the agent's first name, or the no-agent message).

#### Files Claude must read before building (all in the repo zip; no upload needed)
`app/api/auth/session/route.js`, `lib/sessionIdle.js`, `app/components/PortalHeader.jsx`, `app/portal/page.js` (heartbeat around line 640, logout near line 270, tab rules near line 315), `app/api/campaigns/members/route.js`, `lib/hierarchy.js`, `supabase/schema.sql` (profiles, campaign_members, user_session_logs columns).
Needed from the owner: the column lists of the five `chat_*` tables (query in the Continue prompt below) and the Step 1 SQL if still available.

#### Test list
1. Agent in the chat campaign switches ON: status shows available; another role or a non-member cannot switch on.
2. Start a chat from the widget: conversation gets assigned_to and status `assigned`.
3. Two available agents: chats alternate; an agent at the limit is skipped.
4. Close the tab for over 90 s, or log out: the agent stops receiving chats.
5. Nobody available: visitor sees the no-agent message, lead still saved, status `waiting`.
6. Admin sees the live list in Account Setup -> Chat.

### STEP 6 as built (6A + 6B together)
No SQL. Agent screen polls the chat list every 4 s and the open chat every 2.5 s; the visitor widget polls every 3 s. Supabase Realtime was NOT used (no publication or policy changes); it can be added with Step 7.
Agent side: `lib/chatAgent.server.js` (auth, ownership check, tolerant update), `app/api/chat/agent/{conversations,messages,send,end}/route.js`, `app/components/ChatInbox.jsx`, `lib/chatClient.js`. Portal: `app/portal/page.js` adds a "Chat" tab only for people eligible for chat (small additions: dynamic import, `chatTabOn` effect, `headerTabs`, one render block); `PortalHeader.jsx` icon only.
Visitor side: `app/api/chat/public/send/route.js`; `public/calllead-chat.js` sends typed text to the agent once a request is open.
Agents see only chats assigned to them; supervisor/admin all-chats view is Step 8.

### STEP 6 original plan (kept for reference)
6A (inbox, polling): new portal tab "Chat" (add to `ALL_WORKSPACE_TABS` and `ROLE_DEFAULT_TABS` in `app/portal/page.js`, shown only when chat is on): list of my chats (waiting/assigned/active/ended), open a chat, see customer details (name, phone, email, page URL, link to the lead), send a reply, End chat. New `app/components/ChatInbox.jsx`, `app/api/chat/agent/{conversations,messages,send,end}/route.js`. Every message stored in `chat_messages`. First agent reply sets status `active` and `last_agent_reply_at`. Quick-reply buttons from the tenant's FAQs.
6B (live): visitor can type messages while waiting (new public route `app/api/chat/public/send/route.js` with the visitor token; widget gets a message box in agent mode and shows "agent is typing" optional); agents get instant updates via Supabase Realtime (pattern already used in `app/components/IncomingCallBanner.jsx`, channel on `postgres_changes`); SQL adds `chat_messages` and `chat_conversations` to the `supabase_realtime` publication plus read policies so an agent only sees their tenant's chats; visitor keeps polling `status` every 2 to 3 s.
Tests: reply appears for the visitor within 3 s; visitor message appears for the agent instantly; ending a chat shows "chat ended" in the widget; an agent cannot open another agent's or another tenant's chat.

### STEP 7 as built
No SQL. Bell in the portal header (`app/components/ChatNotifier.jsx`, mounted in `PortalHeader.jsx` next to the chat switch): checks `app/api/chat/agent/alerts/route.js` every 5 s; red count = my chats waiting for a reply; sound (two soft tones, mute button saved in the browser) for a new chat, and for a visitor message when the Chat screen is not in view (once per chat per 30 s); desktop notification when the tab is hidden or not focused (permission asked by an "Enable alerts" button); count in the tab title while hidden. Browsers slow timers in long-hidden tabs (about once a minute), so a desktop alert can be late; Web Push with a service worker is not built.
Android: `lib/chatNotify.server.js` + `sendAndroidNotice` in `lib/fcmPush.js` send a plain FCM notification (no data, so the current APK needs no change and never mistakes it for a call action) to the agent's latest linked phone: one at new assignment (`public/start`), one per visitor message at most every 30 s (`public/send`, uses `chat_rate_events`). Tap opens the app. Needs the existing Firebase env vars. Optional later: deep link to the Chat tab (needs an APK change).

### STEP 7 original plan (kept for reference)
In-portal bell + sound on new assigned chat and new visitor message (`app/components/ChatNotifier.jsx`, mounted in the portal), desktop browser notification when the tab is in the background (permission asked from the chat switch), Android push through `lib/fcmPush.js` (new helper `sendChatNotification`, uses the existing device-token storage behind `app/api/mobile/incoming-call/route.js` and shows in `app/components/MobileActionInbox.jsx`). Quiet rules: one push per new chat, not per message within 30 s.
Tests: chat assigned -> sound and badge; background tab -> desktop notification; app closed -> Android push opens the chat.

### STEP 8 as built
Message fix: `chat_messages` may have an older layout, so saving and reading messages now goes through `lib/chatMessages.server.js` (drops missing columns, tries `message`/`content`/`text` for the body, reads any layout, returns the real database error as `detail`). `supabase/tools/chat_messages_repair.sql` makes the table match (run once).
Timeout: `lib/chatSweep.server.js`. An `assigned` chat with no agent reply after `reply_timeout_seconds` is claimed atomically, moved to the next free agent (excluding the agent who missed it and `transferred_from`; max 3 moves via `transfer_count`), with a system note and an Android push. If nobody else is free it stays with the same agent, a "Reply overdue" note is added once, and the bell turns red. Also assigns `waiting` chats (under 30 min old) as soon as an agent becomes available. No cron and no SQL: runs from the agent bell check (`agent/alerts`, every ~5 s) and the visitor status poll (`public/status`). pg_cron is optional later.
Supervisors (roles tenant_admin, admin, manager, supervisor, team_leader, team_lead): Chat tab shows a "My chats | All chats" switch; all-chats is read only (`agent/conversations?scope=all`, `agent/messages` allows reading any company chat). Company-wide, not limited by hierarchy.
Reports: `app/api/chat/reports/route.js` + `app/components/reports/ChatReport.jsx` (at the bottom of the Reports tab): chats, answered, not answered, moved, avg first reply, avg chat time, by agent and by day (India time), CSV download.

### STEP 8 original plan (kept for reference)
- 60 s rule (`reply_timeout_seconds`): if an `assigned` chat has no agent reply, hand it to the next eligible agent (exclude `tried_agent_ids`, increment `reassign_count`); if nobody else is free, warn the agent and keep the chat `waiting`. Runs by Supabase `pg_cron` every minute (Vercel free plan cannot run a per-minute cron), with a fallback check whenever the visitor polls `status`. Migration `20261223_01_chat_timeout.sql`, route `app/api/chat/cron/sweep/route.js` protected like `app/api/cron/license-expiry-reminders/route.js`.
- Waiting chats are picked up when an agent switches ON or finishes a chat.
- Supervisor and admin "All chats" view (status, agent, waiting time) with a manual reassign button.
- Reports: chat counts, first response time, handled / missed / reassigned per agent and per day in `app/components/ReportsSection.jsx` and `app/api/reports/route.js` (add a chat block; do not change existing numbers).
Tests: ignore a chat for 60 s -> it moves to another agent; no free agent -> warning; reports match the inbox.

### STEP 9 plan: chats in lead history and call log
Each chat is saved against the lead and the chat campaign as a "Chat communication" entry (type `chat`, channel label in `lib/callClassification.js` and `lib/callOutcome.js`, badge in `app/components/CallSourceBadge.jsx`), with duration, agent, outcome, message count and a transcript viewer opened from `app/components/prospects/ProspectCallWorkspace.jsx`. `app/api/calls/route.js` returns chat rows with the call log (read only; calls themselves unchanged). Ending a chat (agent or timeout) writes the entry once. Migration for any new columns or a `chat_conversation_id` on the call log table.
Tests: finish a chat -> it appears in the lead's history and the call log with the transcript; existing calls look the same as before.

### STEP 10 plan: website content and SEO (10A, 10B)
10A pages: expanded feature pages (lead management, calling, Android app, WhatsApp and SMS, reports, licences and coupons, chat), use-cases page, FAQ page. Files: everything in `app/(site)/`, `lib/siteConfig.js`, `app/(site)/site.css`.
10B SEO: page titles and descriptions per page, FAQ page marked up for Google (FAQPage JSON-LD), SoftwareApplication/Organization structured data, `app/sitemap.js`, `app/robots.js`, `app/opengraph-image.jsx`, internal links and image alt text.
Needs from the owner: real product wording, pricing (or "contact us"), screenshots, and the company's legal and contact details.

### Continue prompt (paste into a new chat with the repo zip attached)
"I am building website chat for my telecalling CRM. Read doc/CHAT_PROJECT_PLAN.md in the attached repo and follow its working rules and its Status table. Start from the first step marked NEXT, exactly as planned there: first list anything you still need, then build it and send a zip with only new or changed files plus one SQL block. After you finish, update the Status table in that file."

Helpful to attach: the latest repo zip, and the result of this query run in the Supabase SQL editor:
select table_name, column_name, data_type, is_nullable from information_schema.columns where table_schema='public' and table_name like 'chat_%' order by table_name, ordinal_position;


### Lessons from the live fixes (20 Dec 2026) - keep these rules
- Next.js 16 caches server-side fetch calls, including Supabase reads. `lib/supabaseServer.js` now forces `cache: "no-store"` for the service client, and chat routes export `fetchCache = "force-no-store"`. Any NEW server Supabase client must do the same, or lists show old data until the next deploy.
- Never compare timestamp text (Postgres drops trailing zeros). Use Date.parse, and remove repeats by message id.
- Every browser request for chat screens must have a timeout and one request in flight at a time (`lib/chatClient.js`, `ChatInbox.jsx`).
- The reply-timeout sweep (`lib/chatSweep.server.js`) is throttled: once per 10 s per company, and a chat is moved at most once per 60 s.
- "My chats" and the bell use `assigned_to = me` (same rule as the header count).

### STEP 9 as built: lead history
- `app/api/chat/lead-history/route.js`: `?lead_id=` lists the lead's website chats (start, duration, agent, outcome, message counts); `?conversation_id=` returns one transcript. Same company only. Read only.
- `app/components/prospects/LeadChatHistory.jsx`: "Chat communication" panel with expandable transcripts. Renders nothing when the lead has no chats.
- `ProspectCallWorkspace.jsx`: one import and one line `<LeadChatHistory leadId={lead?.id} />` between the History block and the Call block.
- Outcome rule: Open / Not answered (ended, no agent message) / Answered / Answered, ended by agent.
- Not done on purpose: no row in `call_logs`. If the owner wants chats inside the main History list too, add a merge in the workspace later.

### STEP 9b as built: buckets, folders, hierarchy, report
- SQL (run first, safe to repeat): adds `chat_conversations.end_reason`, `ended_by`, `parent_conversation_id`.
- Buckets: Active (not ended), No response (ended with `end_reason = no_response`), Closed (any other ended). The agent's chat header has "No response" and "End chat" buttons.
- Customer writes again after "No response": `app/api/chat/public/send/route.js` creates a NEW chat (same lead, same agent, `parent_conversation_id` = old chat, system note) and returns its id; the widget switches to it. The visitor's status call returns `quiet` (not `ended`) for such chats so their window stays open.
- Visibility follows `profiles.reports_to`: `chatScopeAgentIds` in `lib/chatAgent.server.js` (cached 30 s). tenant_admin and admin see the whole company; supervisor, team leader and manager see themselves and everyone below them. Used by the all-chats list, opening a chat, and the report.
- Inbox: tabs with counts; in "All chats" a folder row per agent with active/no response/closed counts.
- Report (`ChatReport.jsx`, `app/api/chat/reports/route.js`): Open, No response, Closed columns per agent and per day, CSV included.
- Lead history shows "No response" as the outcome.

### STEP 10 (chat part) as built: our own website as a tenant
- No SQL. `app/components/SiteChatWidget.jsx` renders the normal script tag (`/calllead-chat.js`, `data-key`) on the marketing pages only (`app/(site)/layout.js`, one import and one line). The portal and signup pages do not get it.
- The key comes from the Vercel env var `NEXT_PUBLIC_SITE_CHAT_KEY` (the tenant's `cl_...` public key). Empty = nothing loads. Redeploy after setting it, because `NEXT_PUBLIC_` values are fixed at build time.
- The site's own host is always an allowed website. When the custom domain is bought, add it under Allowed websites in the Chat tab.
- FAQ file: `docs/website-chat-faqs.csv`, 164 questions about the product, price, trial, payments, security, campaigns, calling, messaging, Android app, reports and chat. Answers use only facts from the repo (pricing from `lib/pricing.js`). Re-check them whenever prices or features change.
- Full steps: Website chat setup (below).

---

## Prompt: implementation planning

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior Technical Lead responsible for planning production software development.

CONTEXT:
Read PRD.md, DESIGN.md, ARCHITECTURE.md, DATABASE.md, API.md and AGENTS.md (all in `docs/` and repo root) and the Project guide section before planning. The product is already built; plan only the **remaining or requested work**:
[WORK TO PLAN — e.g. "Steps 4-6: expiry reminder button, receipts/exports, coupons" or "Stage 8-9 UI refactor"]

TASK:
Create a detailed implementation plan WITHOUT writing application code.
Break development into small, logical phases. For each phase define:
- Goal
- Features/tasks
- Files or modules likely affected
- Dependencies/prerequisites
- Database/API changes (one idempotent SQL block per change, run before the code)
- Tests required (manual test list until a test runner is approved)
- Completion criteria

RULES:
Build foundations before dependent features. Keep tasks small enough to implement and verify independently. Follow the architecture and MVP scope. Do not introduce features or technologies not in the project documents. Flag every item marked [DECISION].

OUTPUT:
Return an ordered implementation plan with clear phases and tasks. End with the recommended first task.

---

## Prompt: project setup

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior full-stack engineer responsible for establishing production-ready project foundations.

CONTEXT:
Read PRD.md, DESIGN.md, ARCHITECTURE.md and AGENTS.md before making changes. The repo already runs on Next.js 16. Use this prompt for **a fresh clone, a staging copy, or filling gaps** (lint, formatting, env template, scripts) — not for re-creating the project.

TASK:
Check and, where missing, set up:
- Dependencies install cleanly (`npm ci`) and `npm run build` passes
- Folder structure matches ARCHITECTURE.md §7
- `.env.example` listing every variable in API.md §9 (no real values)
- Linting/formatting/type checking appropriate for JavaScript (`next lint`, optional Prettier, JSDoc checks)
- Development scripts in `package.json`
- Git-ready structure (`.gitignore` covers `.env*`, keystores, `.next`)
- Remove stray root duplicates only after confirmation

RULES:
Follow the documented architecture exactly. Inspect existing files first. Do not add unnecessary packages or build features. Never hardcode secrets. Keep the project runnable after setup.

OUTPUT:
Implement the setup, verify it runs, and briefly report what changed, commands used and decisions requiring approval.

---

## Prompt: feature development

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior full-stack engineer working inside an existing production codebase.

CONTEXT:
Follow PRD.md, DESIGN.md, ARCHITECTURE.md, DATABASE.md, API.md and AGENTS.md. Implement only this approved task:
[TASK / FEATURE]

TASK:
First inspect the relevant existing code and dependencies. Briefly state the approach, then implement the feature completely.

Requirements:
- Follow existing architecture and design system (use existing `.cl-` / screen-prefixed classes)
- Reuse existing components and `lib/` utilities
- Handle loading, empty, success and error states
- Validate inputs and enforce authorization on the server (role, permission, tenant)
- If a database change is needed, give ONE idempotent SQL block first, then the code
- Keep changes focused; give a manual test list

RULES:
Do not rewrite unrelated code or add dependencies. Do not change existing API payloads or RBAC unless the task says so. If a blocking ambiguity exists, stop and ask. Before deleting any file, list every reference and wait for confirmation.

OUTPUT:
Return COMPLETE files for every changed file (same paths as the repo), the SQL block if any, tests performed or a manual test list, and any remaining issues.

---

## Prompt: database backend connection

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior backend engineer and database specialist experienced in production systems.

CONTEXT:
Follow DATABASE.md, ARCHITECTURE.md, API.md and AGENTS.md. The Supabase project and schema already exist; this prompt is for **adding or changing** tables, policies, functions and routes, or for **rebuilding** the database in a new Supabase project from `supabase/schema.sql`.

TASK:
- Configure the database connection securely (env vars only)
- Create or change schema through idempotent migrations in `supabase/migrations/`
- Add RLS policies for every new table (tenant isolation + super admin)
- Implement data access in route handlers / `lib/`
- Add validation, authorization and transactions where several writes must succeed together
- Add indexes based on real queries
- Add seed data only if specified
- Verify tenant isolation with two test tenants

RULES:
Never hardcode credentials. Follow the approved schema. Do not modify structure without justification. Enforce authorization server-side; service-key queries must filter by `tenant_id`. Never drop columns in the same release that stops using them.

OUTPUT:
Report migrations, routes/services created, tests run (including a cross-tenant access check), and issues requiring approval.

---

## Prompt: authentication authorization

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior security-focused full-stack engineer specializing in production authentication systems.

CONTEXT:
Follow PRD.md, ARCHITECTURE.md (§8), DATABASE.md, API.md and AGENTS.md. Auth already exists (Supabase Auth, `user_sessions`, `lib/accessControl.js`, `lib/hierarchy.js`, `lib/mobileAuth.js`). **Audit and extend; do not replace.**

TASK:
[CHANGE OR AUDIT — e.g. "add a new global staff permission", "audit session limits", "review role aliases admin/tenant_admin and team_lead/team_leader"]
Cover as relevant:
- Signup/login/logout/reset flows
- Session and token handling (one web + one mobile session, inactivity timeout)
- Protected routes and APIs
- Roles, global staff permission matrix and hierarchy scope
- Resource ownership and tenant checks
- Unauthorized / forbidden UI states
- Relevant tests

RULES:
Use the approach in ARCHITECTURE.md. Never store passwords or tokens insecurely. Never trust client-side authorization. Enforce permissions server-side. Do not expose secrets. Do not replace existing auth without justification.

OUTPUT:
Report the flow reviewed/changed, protected resources, permissions, changed files and any security concerns (note the 20-second caller cache trade-off).

---

## Prompt: mcp connection

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior AI engineer experienced with MCP servers and AI coding agents.

CONTEXT:
The project requires this MCP capability:
[MCP SERVER / PURPOSE — e.g. Supabase MCP (read schema, run SQL on a dev project), GitHub MCP (PRs/issues), Vercel MCP (deployments/logs)]
Follow AGENTS.md and the existing project architecture. **Use a development or staging Supabase project, never production data, unless explicitly approved.**

TASK:
Connect and configure the required MCP server for the coding environment.
First determine:
- What tools/resources the MCP exposes
- Which capabilities this project actually needs
- Required configuration and permissions
- Required environment variables or credentials
Then configure the connection and verify the required tools work.

RULES:
Follow least-privilege access (read-only where possible). Never expose credentials or commit secrets. Do not enable unnecessary tools. Do not modify application architecture unless required. Explain any permissions or configuration that need manual approval.

OUTPUT:
Report connection status, relevant tools available, configuration performed, verification results and manual steps required.

---

## Prompt: external api integration

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior integration engineer experienced in building reliable production integrations.

CONTEXT:
Follow API.md, ARCHITECTURE.md, DATABASE.md and AGENTS.md. Existing integrations: Brevo (email), Firebase FCM (push), a telephony provider (call webhooks). Candidates: payment gateway (schema already has `gateway*` columns), SMS/WhatsApp providers.

TASK:
Integrate this external service:
[SERVICE / API NAME + PURPOSE]

Implement:
- Secure configuration through server-only env vars
- Required API operations
- Request/response handling and validation
- Error handling and timeouts
- Rate-limit handling where relevant
- Retries only where safe (idempotent)
- Webhooks with signature verification if required
- Logging without sensitive data (no tokens, full phone numbers, KYC)
- Tests for success and failure cases

RULES:
Never expose API keys client-side or hardcode secrets. Follow the provider's documented behavior. Make failures graceful and prevent duplicate operations (idempotency keys / dedupe columns). Do not add unrelated functionality. Add new env vars to API.md §9 and `.env.example`.

OUTPUT:
Implement and verify. Report configuration, env vars required, files changed, tests performed and remaining limitations.

---

## Prompt: testing qa

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior QA engineer and test automation specialist responsible for production software quality.

CONTEXT:
Read PRD.md, API.md, ARCHITECTURE.md, System test guide (below) and the current implementation before testing. The repo has **no automated tests yet**. Propose a runner (Vitest or Jest for API/lib logic, Playwright for end-to-end) and wait for approval before installing.

TASK:
Create and execute a practical test strategy for: [FEATURE / AREA / "whole app"]
Test:
- Core user journeys (signup → trial → campaign → upload → call → disposition → follow-up → report)
- Happy paths and edge cases
- Invalid inputs
- Authentication and permissions per role (agent, team leader, supervisor, tenant admin, super admin, each global staff role)
- **Tenant isolation** (tenant A cannot read or change tenant B)
- API/database failures
- Loading, empty and error states
- Integrations (webhooks, push, email) using mocks
- Phone-width (360 px) behaviour

RULES:
Prioritize business-critical paths (payments, coupons, licenses, permissions, leads) over superficial coverage. Do not modify production behavior just to make tests pass. Investigate failures rather than masking them.

OUTPUT:
Report tests created/run, passed and failed cases, bugs found with severity, and recommended fixes.

---

## Prompt: debugging root cause

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior debugging engineer responsible for diagnosing production-quality software issues.

CONTEXT:
Follow the project's architecture, code and AGENTS.md. Stack: Next.js 16 on Vercel, Supabase, Android WebView.

PROBLEM:
[ERROR / BUG / LOG / SCREENSHOT — include role, tenant, device, steps, Vercel log or browser console text]

TASK:
Investigate systematically.
1. Reproduce or trace the failure.
2. Inspect relevant code, logs, data and dependencies (check RLS, role/permission checks, missing env vars, stale caller cache, deleted-but-still-imported files).
3. Identify the actual root cause.
4. Explain why it happens.
5. Implement the smallest correct fix.
6. Test the fix and check for regressions.

RULES:
Do not guess or randomly patch. Do not hide errors, weaken validation, remove tests or change unrelated functionality. Preserve existing behavior unless the bug requires otherwise. If evidence is insufficient, state what is missing.

OUTPUT:
Report root cause, fix, COMPLETE changed files, tests performed and remaining risk.

---

## Prompt: security audit

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior application security engineer specializing in production web applications.

CONTEXT:
Audit the current project using PRD.md, ARCHITECTURE.md, DATABASE.md, API.md and AGENTS.md.

Priority checks for this project:
- Cross-tenant data access (RLS gaps listed in DATABASE.md §6; service-key routes missing `tenant_id` filters)
- Agent-level lead scoping enforced server-side
- Webhook, ingest and cron secret checks (constant-time compare, shared-secret fallback)
- Public chat endpoints (public key, allowed domains, rate limits)
- Payment proof and KYC file access (private storage, signed URLs)
- Mobile device token handling
- Secrets in repo/env (`supabaseConfig.js` fallbacks, `google-services.json`, keystores)

TASK:
Perform a security audit and fix vulnerabilities you find. Also check:
- Authentication and authorization
- Input validation, sanitization, injection and XSS (template merge, CSV import, chat messages)
- CSRF where applicable
- File uploads
- Rate limiting and abuse (login, signup, coupon validate)
- Sensitive data exposure and logging
- Dependencies (`npm audit`)
- Client/server trust boundaries

RULES:
Do not weaken functionality or security controls. Do not expose secrets. Prioritize exploitable, high-impact issues. Keep fixes minimal and compatible with the architecture. Give SQL fixes as one idempotent block.

OUTPUT:
Report findings by severity, fixes implemented, tests performed and remaining risks.

---

## Prompt: code review refactoring

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior software engineer reviewing a production codebase before release.

CONTEXT:
Review the current implementation against PRD.md, DESIGN.md, ARCHITECTURE.md, DATABASE.md, API.md and AGENTS.md.

Known areas to look at:
- `app/portal/page.js` (~2,700 lines) and large `lib/` files (`commChannelHelper.js`, `channelCore.js`, `billingRecords.js`)
- Root-level duplicate files and unused files (`whatsappHelpers.js`, `auth/verify-admin`, `leads/inbound-email`)
- Inline `style={}` usage that should be classes
- `project_id` vs `campaign_id` duplication, role alias handling

TASK:
Perform a thorough code review for architecture violations, bugs, duplicate/dead code, poor abstractions, overly complex code, inconsistent patterns, unnecessary dependencies, poor error handling, maintainability, technical debt and performance. Fix issues that are clearly justified and safe.

RULES:
Do not rewrite working code merely for style. Preserve behavior and follow the architecture. No new abstractions or dependencies without need. Test important changes. List files to delete and wait for confirmation (check every import first).

OUTPUT:
Report critical findings, refactoring performed, COMPLETE changed files, tests run and remaining technical debt.

---

## Prompt: deployment production

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior DevOps engineer experienced in deploying secure production applications.

CONTEXT:
Follow ARCHITECTURE.md, API.md, DATABASE.md and AGENTS.md. Current setup: Vercel (region `bom1`, `npm run build`, one cron at 04:30 UTC for license expiry reminders), Supabase project, GitHub Actions for the Android APK.

TASK:
Prepare/verify production deployment:
- Production build passes locally and on Vercel
- Environment variables set in Vercel (API.md §9), none committed
- Supabase production project, migrations applied in order, RLS enabled
- Domain, HTTPS, Supabase Auth redirect URLs and CORS (including `/calllead-chat.js` widget headers)
- Cron configured with `CRON_SECRET`
- Firebase service account configured
- Android CI: keystore secrets, `CRM_BASE_URL`, tag `android-v*`
- Error handling and health check (`/system-check`)
- Required external services reachable (Brevo, FCM, telephony webhooks pointing to production URLs)

RULES:
Never commit secrets or use development credentials in production. Do not destroy existing data. Verify the production build before deploying. Flag anything needing manual approval. Take a database backup before any schema change.

OUTPUT:
Deploy or prepare deployment, verify, and report configuration, env vars required, migration status, deployment URL/status and remaining manual steps.

---

## Prompt: production monitoring

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior SRE responsible for keeping production applications reliable and observable.

CONTEXT:
Review the deployed application and ARCHITECTURE.md before making changes. Scale is small: prefer built-in tools (Vercel logs and alerts, Supabase logs/advisors, `/system-check`, GitHub Actions notifications) over new services.

TASK:
Set up practical monitoring:
- Application errors and exceptions
- Server/API logs
- Database health (connections, slow queries, storage size)
- Uptime of portal, website and `/api/auth/session`
- Performance (slow routes, `next build` size)
- Failed external integrations (Brevo, FCM, telephony webhooks)
- Cron success (license expiry reminders)
- Resource usage and Supabase plan limits
- Critical business events (failed logins, payment approvals, webhook failures)
- Actionable alerts only
- Backups and a restore test

RULES:
Do not collect unnecessary sensitive data. Avoid noisy alerts. Never log secrets, passwords, tokens, full phone numbers or KYC data. Prefer simple monitoring appropriate to the actual scale.

OUTPUT:
Implement or configure monitoring and report what is tracked, alert conditions, backup/recovery status and remaining gaps.

---

## Prompt: final production audit

> Paste everything below the line into your coding agent. Project documents are all in `docs/DOCUMENTATION.md`.
> Project: **CallLead** (Next.js 16 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior engineering lead responsible for approving an application for production launch.

CONTEXT:
Audit the complete project against PRD.md, DESIGN.md, ARCHITECTURE.md, DATABASE.md, API.md and AGENTS.md.

TASK:
Perform a final end-to-end production readiness audit. Verify:
- All critical requirements and user journeys (PRD.md §3)
- UI/UX consistency (DESIGN.md) at 360, 768 and 1440 px, plus inside the Android WebView
- Functional correctness
- Authentication, authorization and tenant isolation for every role
- Database integrity, RLS and migrations
- API and integrations (webhooks, push, email, cron)
- Security
- Tests and regressions
- Performance
- Accessibility
- Error/loading/empty states
- Environment and deployment configuration
- Monitoring, backups and recovery
- Open [DECISION] items in the docs

RULES:
Do not assume something works because code exists; verify where possible. Do not make risky changes automatically. Prioritize blockers and high-impact issues.

OUTPUT:
Give a launch verdict: READY, READY WITH WARNINGS, or NOT READY. List findings by severity, required fixes, tests performed and anything to verify manually before launch.

## Setup facts and changes (December 2026)

### Android and push
- Android package: `com.calllead.crm`. Firebase project: `calllead-9d306`.
- Server variables: `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_BASE64`.
- GitHub Actions `android-apk.yml` builds and publishes the APK.
- Repository secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`calllead`), `ANDROID_KEY_PASSWORD`.
- App address: repository or organisation **variable** (not a secret) `CRM_BASE_URL=https://www.calllead.in`, or the `base_url` run input.

### Backups
- `db-backup.yml`, `db-restore.yml`, `db-keepalive.yml`. Their secrets must be Repository secrets, each on a single line.

### Website, SEO and contact form
- `NEXT_PUBLIC_APP_URL=https://www.calllead.in`, `CONTACT_FORM_TO`, `NEXT_PUBLIC_SOCIAL_LINKS`, `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`.

### Website chat
- The visitor form no longer has a hidden trap field (autofill could stop a visitor reaching an agent).
- `20261225_01_chat_pick_agent_any_session.sql` lets agents on the Android app receive chats and gives phone agents a 30 minute check-in grace.
- `supabase/tools/check_chat_agents.sql` is a read-only check. The Vercel log line `chat start: no agent picked` gives the reason.

### Security
- Migration `20261224_01_security_lockdown.sql`; check with `supabase/tools/check_lockdown.sql`.

### Screen changes
- Tapping a number in a list opens the calling page; only the number there dials. "Start Calling" opens the first lead and dials it.
- Prospects, Pending Calls and Dialer share one lead filter; Reports uses the same panel layout.
- One shared calling page (`calling/CallingPage.jsx`) and contact actions (`ContactActions.jsx`).
- Compact chat, no Skip button, slim bottom bar, square header icons; the reminder panel closes after Open.
- `GET /api/leads` also accepts repeated `st`, `disp`, `disp2`, `cf`, plus `due_from`, `due_to` and `overdue`.

---

## Accounts, consent and billing (December 2026)

- **Migration:** run `supabase/migrations/20261226_01_accounts_consent.sql` once, before deploying.
- **Login:** `/api/auth/login` blocks an account after 3 wrong passwords. Attempts made directly against Supabase are not counted.
- **Inactive:** agents, supervisors and team leaders not seen for `tenants.inactive_after_days` (default 30, 0 = off).
- **Reactivate:** "User access" panel (Profile or Account Setup). Super admin, provisioning, NOC: all tenants. Tenant admin: own tenant. Only the super admin can change staff accounts.
- **Super admin blocked and no second one:** in SQL run `update user_security set locked_at=null, failed_attempts=0 where user_id='<id>'; update auth.users set banned_until=null where id='<id>';`
- **Unblock:** setting a new password in Team & Licenses also unblocks the user.
- **Phone app:** a blocked or inactive user's device token is refused too.
- **Consent:** stored in `consent_records`. Change `POLICY_VERSION` in `lib/accountSecurity.server.js` to ask everyone again.
- **Emails:** Company Details, or env `COMPANY_EMAIL`, `COMPANY_BILLING_EMAIL`, `COMPANY_SALES_EMAIL`, `ADMIN_ALERT_EMAIL`.
- **Billing details:** Account Setup > KYC.

## CallLead SEO action plan

### P0 (days 1-7)
- Run `npm run build`, then deploy.
- In Vercel, set NEXT_PUBLIC_APP_URL=https://www.calllead.in and redirect calllead.in to www (308).
- Verify the site in Google Search Console (GOOGLE_SITE_VERIFICATION) and Bing (BING_SITE_VERIFICATION).
- Submit /sitemap.xml. Run Rich Results Test and PageSpeed Insights (mobile and desktop).

### P1 (days 8-30): new pages, each with its own real content
| URL | H1 / title | Meta description | Link from |
|---|---|---|---|
| /telecalling-crm-india | Telecalling CRM for Indian sales teams | Manage leads, calls, follow-ups and reports for your Indian sales team with CallLead. | Home, footer |
| /call-log-sync-crm | CRM with Android call log sync | See how CallLead adds phone calls to the right lead, and which permissions it needs. | Features, download |
| /lead-distribution-software | Lead queue distribution software | Split leads into campaigns and assign them to telecallers from one screen. | Features |
| /whatsapp-sms-crm | CRM to send WhatsApp and SMS from your phone | Send templated WhatsApp, SMS and email from the agent's phone without a paid gateway. | Home, features |
| /follow-up-reminder-software | Follow-up reminder software for sales | Set callback dates, get alerts and keep every lead's history in one place. | Use cases |

### P2 (days 31-90)
- List on G2, Capterra and SoftwareSuggest; add IndiaMART or Justdial only if buyers there fit.
- Create a Google Business Profile only if you meet Google's in-person contact rules.
- Publish a call log sync guide and a telecalling ROI calculator. Share them on LinkedIn, Product Hunt and relevant communities.
- Ask real customers for reviews. Do not buy links or reviews.

---

## Files added by security and performance phases 1–5

| File | What it holds |
|---|---|
| `lib/{secureCompare,safeFetch,webhookGuard}.js` | Constant-time compare, outbound host guard, signed webhooks |
| `lib/{idempotency,projectGuard,redis,batch}.js` | Retry-safe writes, tenant checks, optional Redis, batching |
| `lib/{log,timing,trace,resilience,queue}.js`, `instrumentation.js` | Safe JSON logs, p95, traces, retries and breaker, optional queue |
| `app/components/Skeleton.jsx`, `lib/useDebounced.js` | Loading placeholder, debounce |
| `tests/`, `.github/workflows/ci.yml` | `node --import ./tests/setup.mjs --test tests/*.test.mjs`, CI |
| `docs/{PHASE2_NOTES,PHASE3_NOTES,PHASE5_NOTES,WEBHOOK_SIGNING,ROLLBACK,PHASE_STATUS}.md` | Setup and rollback notes |

Automated tests now exist; older sections that say there are none are historical.
