# PRD — S2C Telecalling CRM

> Source of truth for product scope. Written from the existing codebase (`PROJECT_GUIDE.md`, `supabase/schema.sql`, `lib/accessControl.js`, `lib/hierarchy.js`, `app/api/*`).
> Items marked **[ASSUMPTION]** are inferred and need your confirmation. Items marked **[DECISION]** need your approval.

## 1. Problem and value proposition

**Problem.** Small and mid-size Indian sales and telecalling teams run calls from spreadsheets and personal phones. Managers cannot see who called whom, what the outcome was, or which follow-ups are due. Call data stays on agents' phones.

**Value.** One multi-company (multi-tenant) CRM where:
- Leads are organised into **campaigns** and assigned to agents.
- Agents call, SMS, WhatsApp or email from one screen, with a laptop-to-phone handoff via the Android app.
- Every call is logged with a disposition, notes and follow-up date.
- Managers get reports and agent activity tracking.
- The platform owner sells **licenses (seats)**, verifies payments and KYC, and manages companies.

## 2. Target users and roles

| Role | Who | Main goals |
|---|---|---|
| `super_admin` | Platform owner | Manage all tenants, licenses, payments, coupons, staff access, platform setup |
| Global staff: `billing`, `billing_admin`, `provisioning`, `noc`, `support`, `knock` | Platform employees | Narrow, permission-based duties (see §7) |
| `tenant_admin` / `admin` | Customer company admin | Users, campaigns, settings, KYC, payments, chat settings |
| `supervisor`, `team_leader` / `team_lead` | Customer managers | Oversee agents, prospects, reports within their hierarchy |
| `agent` | Calling executive | Work the call queue, log outcomes, follow-ups |

## 3. Core user journeys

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

## 4. Features and functional requirements

### 4.1 Authentication and sessions
- Email + password login via Supabase Auth; password reset by email link.
- One active **web** session and one **mobile** session per calling user; seat check on login.
- Auto-logout after inactivity (per-tenant `inactivity_timeout_minutes`, default 15).
- Admin actions and login history are logged.

### 4.2 Tenants and licensing
- Tenants have status (active / disabled / suspended / inactive), trial dates, `max_licenses`, `tenant_code`.
- License periods (seat blocks) can be added or ended by authorised staff.
- Team & Licenses screen: tenant admin creates users and assigns them to seats.

### 4.3 Payments, KYC, coupons
- Transactions with payment proof upload and approve/reject flow.
- Receipt view (HTML) and PDF receipt.
- Coupons (percent off, optional cap, validity window, max uses, one-per-tenant, tenant-specific): super admin manages; tenant redeems on payment page; use is released when payment is rejected.
- KYC document upload and review.

### 4.4 Campaigns
- Campaign CRUD, members, archive.
- Per-campaign: lead statuses, dispositions, custom fields, disposition forms, SMS / email / WhatsApp templates, rules.
- Global Campaign Defaults preset for new campaigns.

### 4.5 Prospects (leads)
- Browse with filters, add, edit, transfer, soft-delete with Recycle Bin restore.
- Lookup by phone; lead origin tracking (upload, API, chat, manual).
- Over-1000-row reads must be paginated server-side.

### 4.6 Calling
- Pending Calls queue and Dialer with active call card, templates, dispositions and forms.
- Call timer, call direction/outcome classification.
- Laptop → phone handoff for call/SMS/WhatsApp/email.
- Incoming call alert on laptop; call log sync from Android.
- Call webhook ingestion from telephony (SmartCall / Simple2Call), secret-protected.

### 4.7 Follow-ups
- Scheduled follow-ups per lead; alerts banner; list with filters.

### 4.8 Reports
- Call and disposition reports, agent duration, channel sends, agent tracking, charts.
- CSV export gated by the `download_data` permission.

### 4.9 Account Setup (tenant) and Platform Setup (super admin)
- Company details, KYC, global campaign defaults, payments, license history, coupons, chat settings and FAQs, global staff access.

### 4.10 Public website
- Home, features, pricing (with calculator), contact, download, privacy, terms; sitemap, robots, manifest, OG image.

### 4.11 System check
- `/system-check` page and `admin/system-check` API for platform health.

## 5. Non-functional requirements

- **Security:** tenant isolation enforced by Supabase RLS and server-side checks; secrets only in environment variables; service key never reaches the browser.
- **Performance:** portal usable on mid-range Android phones and slow networks; lazy-load heavy modals, memoise long lists.
- **Responsive:** 1 column on phone, 2 on tablet, 3–4 on desktop; wide tables scroll or become cards; modals full-screen on phones.
- **Availability:** hosted on Vercel (Mumbai region `bom1`) + Supabase; target is simple, single-region.
- **Compliance [ASSUMPTION]:** Indian context (GST, PAN, INR, +91 phone formats); personal data of leads must be protected and exportable only with permission.
- **Auditability:** admin activity and session logs retained.

## 6. Pages and screens

| Area | Screens |
|---|---|
| Public | Home, Features, Pricing, Contact, Download, Privacy, Terms, Signup, Reset password |
| Portal tabs | Campaigns, Dialer, Follow-ups, Reports, Profile, Team & Licenses, Tenants, Payments (Transactions), Account Setup, Platform Setup |
| Campaign detail | Prospects, Pending Calls, Members, Settings, WhatsApp Templates |
| Overlays | Incoming call banner, mobile action inbox, channel handoff chooser, help guide, filter drawer, recycle bin, edit forms |
| Embed | `/embed/chat` widget page |
| Admin | `/system-check` |

Every data screen must define **loading, empty, error, success and disabled** states.

## 7. Roles and permissions

- **Tenant roles** are hierarchical: agent → team leader / supervisor → tenant admin. Managers see only their downline (`lib/hierarchy.js`, `lib/leadScope.js`).
- **Global staff** use a granular capability matrix (`lib/accessControl.js`): tenants, seat blocks, license history, payment approval, KYC approval, reports, activity tracker, campaigns (view/create/edit/delete), campaign settings (view/edit), prospects (view/add/edit/delete), and `download_data`. Defaults follow separation of duties; super admin can override per user.
- **Rule:** all permission checks run on the server. The UI only hides controls.

## 8. Data requirements

Tenants, profiles, projects (campaigns), leads, calls and call logs, follow-ups, dispositions and forms, templates (SMS / email / WhatsApp), statuses, fields, device actions, mobile devices, incoming call events, license periods, transactions, KYC, coupons, chat tables, sessions and activity logs. Details are in `DATABASE.md`.

**Sensitive data:** lead phone numbers and emails, PAN, GSTIN, billing address, KYC documents, payment proofs, call data.

## 9. Integrations

| Service | Purpose |
|---|---|
| Supabase | Database, auth, storage |
| Vercel | Hosting, cron (`/api/cron/license-expiry-reminders`, 04:30 UTC daily) |
| Firebase Cloud Messaging | Push to Android app |
| Brevo (Sendinblue) | Transactional email (verification, expiry reminders) |
| SmartCall / Simple2Call / generic telephony | Call event webhooks |
| GitHub Actions | Android APK build |

## 10. Loading, empty and error states (global rules)

- **Loading:** skeleton or inline spinner, never a blank screen.
- **Empty:** short explanation + the one next action (e.g. "No prospects yet — upload a CSV").
- **Error:** plain-language message, retry where safe, no raw error text or stack traces.
- **Disabled:** show why (e.g. "Trial ended — contact billing").

## 11. MVP scope

**In scope (current product):** everything in §4.

**Out of scope for now:**
- Native iOS app (a placeholder store URL exists in config) **[ASSUMPTION]**
- AI-based chat answers (chat uses keyword FAQ matching only)
- Inbound email to leads (removed feature)
- Online payment gateway (payments are manual proof + approval) **[ASSUMPTION]**
- Fixed-amount coupons (percent only)
- Call recording (recording-related files were removed in the UI refactor) **[ASSUMPTION]**

## 12. Success criteria

- A new company can sign up, get a trial, create a campaign, upload leads and make a logged call within 15 minutes without support.
- No cross-tenant data leaks (verified by RLS and API tests).
- `next build` passes on Vercel on every push.
- Agents on a 360 px-wide phone can complete the call → disposition → follow-up flow.
- Billing staff can approve a payment and see seats activate without manual SQL.

## 13. Open decisions for you

1. **[DECISION]** Confirm the out-of-scope list in §11, especially call recording and online payments.
2. **[DECISION]** `role` naming: `admin` vs `tenant_admin`, and `team_lead` vs `team_leader` both exist in code. Keep both aliases or standardise?
3. **[DECISION]** Legacy routes (`auth/verify-admin`, `leads/inbound-email`, unused `whatsappHelpers.js`) — remove or keep?
4. **[DECISION]** `SECURITY.md` is still the GitHub template and lists versions (5.1.x, 4.0.x) that do not match `package.json` (0.1.0). Replace with real contact and policy?
