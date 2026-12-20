# DATABASE — S2C Telecalling CRM

> Source: `supabase/schema.sql` (snapshot of 31 public tables + later additions). Describes the model and the rules for changing it.
> **[DECISION]** = needs your approval. **[ASSUMPTION]** = inferred, verify against the live database.

## 1. Technology

- **PostgreSQL on Supabase** (Auth, Storage, RLS).
- Project URL region: managed by Supabase; app hosted in Mumbai.
- Helper SQL functions the policies depend on: `current_user_role()`, `current_user_tenant_id()`, `crm_auth_tenant_id()`. They are **not defined in `schema.sql`** — export and add them. **[DECISION]**

## 2. Tables by domain

### Tenancy and people
| Table | Purpose | Key columns |
|---|---|---|
| `tenants` | A customer company | `id`, `name`, `status` (active/disabled/suspended/inactive), `max_licenses`, `license_type`, `trial_starts_at/ends_at`, `tenant_code`, billing + KYC text fields, `inactivity_timeout_minutes`, `telephony_config` (jsonb) |
| `profiles` | A user (1:1 with auth user) | `id`, `tenant_id`, `role`, `is_active`, `reports_to`, `phone_number`, `permissions`, `visible_tabs`, `hidden_tabs` |
| `user_sessions` | Active web/mobile sessions | `user_id`, `device_type`, `token_hash`, `enforce_single`, `revoked_at` |
| `user_session_logs` | Login history | `status`, `logged_in_at`, `ended_at`, `end_reason`, `ip_address` |
| `admin_activity_logs` | Audit trail | `actor_*`, `category`, `action`, `entity_*`, `details` |

### Campaigns and configuration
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

### Leads and calls
| Table | Purpose |
|---|---|
| `leads` | Prospects (`customer_name`, `phone`, `email`, `custom_data`, `call_status`, `assigned_to`, `last_called_at`) |
| `calls` | Simple call record (`disposition`, `notes`, `duration_seconds`) |
| `call_logs` | Detailed call record (`call_state`, `disposition_id`, `call_custom_data`, `raw_webhook_payload`) |
| `follow_ups` | Scheduled callbacks (`scheduled_at`, `status`) |
| `channel_send_logs` | SMS / WhatsApp / email opens |

### Mobile / device
| Table | Purpose |
|---|---|
| `mobile_devices` | Linked phones (`token_hash`, `fcm_token`, `revoked_at`) |
| `device_actions` | Laptop → phone actions (`pending` → done) |
| `device_calls` | Calls synced from phone |
| `incoming_call_events` | Incoming call alerts for laptop |

### Licensing and money
| Table | Purpose |
|---|---|
| `license_periods` | Seat blocks (`seat_count`, `starts_at`, `ends_at`) |
| `license_expiry_reminders`, `license_expiry_reminder_log` | Reminder history |
| `tenant_kyc` | KYC details and status |
| `tenant_storage` | Storage quota and retention |
| `transactions` | Payments (`amount`, `status`, `seats_added`, `duration_days`, gateway fields, `metadata`) |
| `coupons`, `coupon_redemptions` | Discounts and usage (`applied` / `cancelled`) |

### Chat (added after snapshot — see `doc/CHAT_PROJECT_PLAN.md`)
`chat_settings`, `chat_faqs`, `chat_conversations`, `chat_messages`, `chat_rate_events`. **Not in `schema.sql`** — add. **[DECISION]**

## 3. Relationships (summary)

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

## 4. Constraints and validation

- Primary keys are `uuid` with `gen_random_uuid()`.
- `tenants.status` and `max_licenses >= 0` have CHECK constraints.
- `coupons`: unique index on `upper(code)`; percent 1–100 **[add CHECK]**.
- **Gaps to review [DECISION]:**
  - Both `project_id` and `campaign_id` exist on many tables (`dispositions`, `follow_ups`, `campaign_members`, `campaign_statuses`, `call_fields`, `project_fields`). This duplication risks drift. Pick one and migrate.
  - Both `calls` and `call_logs` store call outcomes. Document which is source of truth per report.
  - `recording_url`, `recording_*` columns remain although recording UI was removed. Drop after confirming no data is needed.
  - Phone uniqueness per campaign is not enforced in the schema (import logic handles it). Consider a unique index on `(tenant_id, project_id, normalized_phone)` **[ASSUMPTION]**.

## 5. Indexes

The snapshot has ~94 index/constraint lines. Rules for new ones, based on real queries:
- `leads (tenant_id, project_id, assigned_to, call_status)` for queues.
- `leads (tenant_id, phone)` for lookup-by-phone.
- `follow_ups (tenant_id, agent_id, status, scheduled_at)` for alerts.
- `call_logs (tenant_id, project_id, created_at)` and `(agent_id, created_at)` for reports.
- `device_actions (user_id, status, created_at)` for the phone inbox.
- Check what exists before adding; no duplicates.

## 6. Ownership and authorization

- Every business table has `tenant_id`.
- **Tenant users:** policies `tenant_all_*` allow rows where `tenant_id = current_user_tenant_id()`.
- **Super admin:** `super_admin_all_*` policies allow everything.
- **Personal tables** (`device_actions`, `incoming_call_events`): own rows only (`user_id = auth.uid()`).
- **Logs** (`admin_activity_logs`): service role only.
- **Gaps:** `calls`, `channel_send_logs`, `device_calls`, `mobile_devices`, `tenant_storage`, `user_sessions`, `campaign_*` templates have RLS **enabled** but **no policy appears in the snapshot**. That means only the service key can use them. Confirm this is intended **[DECISION]**.
- **Important:** tenant policies on `leads` allow any user in the tenant to read all leads at DB level. Role-based scoping (agent sees only own leads) is enforced in API code (`lib/leadScope.js`). Never let the browser query `leads` directly with the user token for agents. **[ASSUMPTION: verify]**

## 7. Sensitive data

| Data | Where | Handling |
|---|---|---|
| Lead phone, email | `leads`, `calls` | Tenant-scoped; hidden by `hide_phone_numbers`; export needs `download_data` |
| PAN, GSTIN, billing address | `tenants`, `tenant_kyc` | Billing/super admin only |
| KYC documents, payment proofs | Supabase Storage | Private bucket, signed URLs |
| Webhook payloads | `call_logs.raw_webhook_payload` | May hold phone numbers; limit retention |
| Session / device tokens | `token_hash` columns | Hash only, never plain |
| Chat visitor token | stored as SHA-256 hash | Never log |

## 8. Migrations and seed

- **Today:** one snapshot file plus manual SQL blocks run in the Supabase SQL editor.
- **Plan [DECISION]:** create `supabase/migrations/YYYYMMDD_NN_name.sql`, one SQL block per change, idempotent (`IF NOT EXISTS`), run in order. `schema.sql` regenerated after each release.
- **Rules:** additive first; never drop a column in the same release that stops using it; back up before destructive SQL.
- **Seed:** `globalDefaultsPreset.js` provides starter campaign defaults; chat starter FAQs seed on enable. No other seed data.

## 9. Backup and recovery

- Use Supabase backups (daily on paid plans; Point-in-Time Recovery if enabled). **[ASSUMPTION: confirm plan]**
- Quarterly: restore a backup into a scratch project and run `/system-check`.
- Storage buckets (KYC, proofs) need their own backup/export plan. **[DECISION]**
- Keep `schema.sql` in git as the rebuild reference.
