-- CallLead FULL database schema = original schema.sql + migrations 20261224_01 to _04.
-- Use this to build a complete empty database. Safe to re-run.

-- =============================================================================
-- Supabase Public Schema Snapshot (CallLead)
-- Generated from live Supabase catalog (31 tables in public schema)
-- Safe to re-run: constraints are added only if missing, policies are dropped and
-- recreated, tables/columns/indexes use IF NOT EXISTS.
-- Note: RLS policies referencing helper functions like current_user_role()
--       and current_user_tenant_id() assume those helper functions exist.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.tenants (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  status text DEFAULT 'active'::text NOT NULL,
  max_licenses integer DEFAULT 5 NOT NULL,
  telephony_config jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  tenant_code text,
  updated_by uuid,
  updated_at timestamp with time zone DEFAULT now(),
  license_type text DEFAULT 'paid'::text NOT NULL,
  trial_ends_at timestamp with time zone,
  legal_name text,
  business_type text,
  pan_number text,
  gstin text,
  billing_email text,
  billing_phone text,
  billing_address text,
  billing_state text,
  kyc_document_path text,
  kyc_document_name text,
  trial_starts_at timestamp with time zone,
  inactivity_timeout_minutes integer DEFAULT 15 NOT NULL,
  CONSTRAINT tenants_pkey PRIMARY KEY (id),
  CONSTRAINT tenants_max_licenses_check CHECK (max_licenses >= 0),
  CONSTRAINT tenants_status_check CHECK (status = ANY (ARRAY['active'::text, 'disabled'::text, 'suspended'::text, 'inactive'::text]))
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid NOT NULL,
  tenant_id uuid,
  full_name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  user_id text,
  reports_to uuid,
  telephony_type text DEFAULT 'mobile'::text NOT NULL,
  phone_number text,
  visible_tabs text[],
  hidden_tabs text[],
  permissions jsonb DEFAULT '{}'::jsonb,
  created_by_super_admin boolean DEFAULT false,
  status text DEFAULT 'active'::text NOT NULL,
  active_session_token text,
  active_session_started_at timestamp with time zone,
  active_session_device text,
  inactivity_timeout_minutes integer,
  active_web_session_token text,
  active_mobile_session_token text,
  CONSTRAINT profiles_pkey PRIMARY KEY (id),
  CONSTRAINT profiles_role_check CHECK (role = ANY (ARRAY['super_admin'::text, 'platform_ops'::text, 'tenant_admin'::text, 'admin'::text, 'manager'::text, 'supervisor'::text, 'team_leader'::text, 'team_lead'::text, 'agent'::text, 'billing'::text, 'billing_admin'::text, 'support'::text, 'noc'::text, 'knock'::text, 'provisioning'::text])),
  CONSTRAINT profiles_telephony_type_check CHECK (telephony_type = ANY (ARRAY['mobile'::text, 'simple2call'::text]))
);

CREATE TABLE IF NOT EXISTS public.projects (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  status text DEFAULT 'active'::text NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  ingest_token text,
  inbound_email text,
  hide_phone_numbers boolean DEFAULT false NOT NULL,
  CONSTRAINT projects_pkey PRIMARY KEY (id),
  CONSTRAINT projects_status_check CHECK (status = ANY (ARRAY['active'::text, 'archived'::text, 'paused'::text, 'completed'::text, 'inactive'::text]))
);

CREATE TABLE IF NOT EXISTS public.dispositions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  project_id uuid,
  name text NOT NULL,
  requires_followup boolean DEFAULT false NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  campaign_id uuid,
  secondary_options jsonb DEFAULT '[]'::jsonb NOT NULL,
  sub_dispositions jsonb DEFAULT '[]'::jsonb NOT NULL,
  linked_status text,
  secondary_config jsonb DEFAULT '[]'::jsonb,
  call_result text,
  sort_order integer DEFAULT 0,
  CONSTRAINT dispositions_pkey PRIMARY KEY (id),
  CONSTRAINT dispositions_call_result_check CHECK ((call_result IS NULL) OR (call_result = ANY (ARRAY['connected'::text, 'not_connected'::text])))
);

CREATE TABLE IF NOT EXISTS public.leads (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  customer_name text,
  phone text NOT NULL,
  email text,
  custom_data jsonb DEFAULT '{}'::jsonb NOT NULL,
  call_status text DEFAULT 'pending'::text NOT NULL,
  assigned_to uuid,
  last_called_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  city text,
  company text,
  state text,
  pincode text,
  source text,
  notes text,
  status text DEFAULT 'new'::text,
  disposition text,
  follow_up_at timestamp with time zone,
  custom_fields jsonb DEFAULT '{}'::jsonb,
  full_name text,
  name text,
  form_responses jsonb DEFAULT '{}'::jsonb,
  is_closed boolean DEFAULT false,
  campaign_id uuid,
  created_by uuid,
  lead_origin text,
  phone_normalized text,
  phones_normalized text[] DEFAULT '{}'::text[] NOT NULL,
  CONSTRAINT leads_pkey PRIMARY KEY (id),
  CONSTRAINT leads_call_status_check CHECK (call_status = ANY (ARRAY['pending'::text, 'called'::text, 'follow_up'::text, 'completed'::text, 'cancelled'::text]))
);

CREATE TABLE IF NOT EXISTS public.call_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  agent_id uuid,
  external_call_id text,
  call_state text DEFAULT 'initiated'::text NOT NULL,
  duration_seconds integer DEFAULT 0 NOT NULL,
  disposition_id uuid,
  disposition_name text,
  call_custom_data jsonb DEFAULT '{}'::jsonb NOT NULL,
  recording_url text,
  raw_webhook_payload jsonb,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  ended_at timestamp with time zone,
  custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL,
  notes text,
  started_at timestamp with time zone DEFAULT now(),
  disposition text,
  phone text,
  status text,
  follow_up_at timestamp with time zone,
  provider text DEFAULT 'smartcall'::text,
  direction text DEFAULT 'outbound'::text,
  form_responses jsonb DEFAULT '{}'::jsonb,
  campaign_id uuid,
  source text DEFAULT 'web'::text,
  android_call_id text,
  call_outcome text,
  call_direction text,
  call_status text,
  CONSTRAINT call_logs_pkey PRIMARY KEY (id),
  CONSTRAINT call_logs_call_outcome_chk CHECK ((call_outcome IS NULL) OR (call_outcome = ANY (ARRAY['outgoing_connected'::text, 'outgoing_not_connected'::text, 'incoming_connected'::text, 'incoming_missed'::text]))),
  CONSTRAINT call_logs_call_state_check CHECK (call_state = ANY (ARRAY['initiated'::text, 'ringing'::text, 'connected'::text, 'on_hold'::text, 'transferred'::text, 'ended'::text, 'failed'::text])),
  CONSTRAINT call_logs_direction_chk CHECK (direction = ANY (ARRAY['inbound'::text, 'outbound'::text])),
  CONSTRAINT call_logs_outcome_chk CHECK (call_outcome = ANY (ARRAY['outgoing_connected'::text, 'outgoing_not_connected'::text, 'incoming_connected'::text, 'incoming_missed'::text])),
  CONSTRAINT call_logs_source_chk CHECK ((source IS NULL) OR (source = ANY (ARRAY['web'::text, 'android_app'::text]))),
  CONSTRAINT call_logs_call_direction_chk CHECK ((call_direction IS NULL) OR (call_direction = ANY (ARRAY['incoming'::text, 'outgoing'::text, 'missed'::text, 'outbound'::text]))),
  CONSTRAINT call_logs_call_status_chk CHECK ((call_status IS NULL) OR (call_status = ANY (ARRAY['connected'::text, 'not_connected'::text, 'dropped'::text])))
);

CREATE TABLE IF NOT EXISTS public.calls (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid,
  project_id uuid,
  lead_id uuid,
  user_id uuid,
  phone text,
  disposition text,
  secondary_disposition text,
  notes text,
  duration_seconds integer DEFAULT 0 NOT NULL,
  call_sid text,
  status text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT calls_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.follow_ups (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  agent_id uuid NOT NULL,
  call_log_id uuid,
  scheduled_at timestamp with time zone NOT NULL,
  notes text,
  status text DEFAULT 'scheduled'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  campaign_id uuid,
  CONSTRAINT follow_ups_pkey PRIMARY KEY (id),
  CONSTRAINT follow_ups_status_check CHECK (status = ANY (ARRAY['scheduled'::text, 'notified'::text, 'completed'::text, 'cancelled'::text]))
);

CREATE TABLE IF NOT EXISTS public.campaign_email_templates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  campaign_id uuid,
  name text NOT NULL,
  from_name text DEFAULT ''::text NOT NULL,
  reply_to_email text DEFAULT ''::text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  variable_defaults jsonb DEFAULT '{}'::jsonb NOT NULL,
  is_default boolean DEFAULT false NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT campaign_email_templates_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.campaign_forms (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid,
  campaign_id uuid NOT NULL,
  name text NOT NULL,
  fields jsonb DEFAULT '[]'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  project_id uuid,
  linked_dispositions jsonb DEFAULT '[]'::jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT campaign_forms_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.campaign_import_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid,
  project_id uuid,
  file_name text,
  uploaded_by_id uuid,
  uploaded_by_name text,
  uploaded_by_role text,
  status text DEFAULT 'Imported'::text NOT NULL,
  unique_key text DEFAULT 'phone'::text NOT NULL,
  summary jsonb DEFAULT '{}'::jsonb NOT NULL,
  rows jsonb DEFAULT '[]'::jsonb NOT NULL,
  headers jsonb DEFAULT '[]'::jsonb NOT NULL,
  raw_rows jsonb DEFAULT '[]'::jsonb NOT NULL,
  column_mapping jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  campaign_id uuid,
  CONSTRAINT campaign_import_logs_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.campaign_members (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid,
  user_id uuid NOT NULL,
  member_role text DEFAULT 'agent'::text,
  created_at timestamp with time zone DEFAULT now(),
  project_id uuid,
  campaign_id uuid,
  CONSTRAINT campaign_members_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.campaign_rules (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid,
  campaign_id uuid NOT NULL,
  trigger_type text DEFAULT 'disposition'::text NOT NULL,
  trigger_value text NOT NULL,
  action_type text NOT NULL,
  template_id uuid,
  config jsonb DEFAULT '{}'::jsonb,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT campaign_rules_pkey PRIMARY KEY (id),
  CONSTRAINT campaign_rules_action_type_check CHECK (action_type = ANY (ARRAY['send_email'::text, 'send_sms'::text]))
);

CREATE TABLE IF NOT EXISTS public.campaign_sms_templates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  campaign_id uuid,
  name text NOT NULL,
  sender_id text DEFAULT ''::text NOT NULL,
  dlt_template_id text DEFAULT ''::text NOT NULL,
  body text NOT NULL,
  variable_defaults jsonb DEFAULT '{}'::jsonb NOT NULL,
  is_default boolean DEFAULT false NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT campaign_sms_templates_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.campaign_statuses (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid,
  project_id uuid,
  campaign_id uuid,
  name text NOT NULL,
  status_type text DEFAULT 'open'::text NOT NULL,
  color text,
  sort_order integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT campaign_statuses_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.campaign_whatsapp_templates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  campaign_id uuid,
  name text NOT NULL,
  body text NOT NULL,
  is_default boolean DEFAULT false NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  category text DEFAULT 'general'::text NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  variable_defaults jsonb DEFAULT '{}'::jsonb NOT NULL,
  CONSTRAINT campaign_whatsapp_templates_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.channel_send_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid,
  user_id uuid NOT NULL,
  user_role text,
  channel text NOT NULL,
  lead_id uuid,
  project_id uuid,
  template_id text,
  source text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT channel_send_logs_pkey PRIMARY KEY (id),
  CONSTRAINT channel_send_logs_channel_check CHECK (channel = ANY (ARRAY['sms'::text, 'whatsapp'::text, 'email'::text]))
);

CREATE TABLE IF NOT EXISTS public.communication_templates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid,
  campaign_id uuid,
  channel text NOT NULL,
  name text NOT NULL,
  subject text,
  body text NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT communication_templates_pkey PRIMARY KEY (id),
  CONSTRAINT communication_templates_channel_check CHECK (channel = ANY (ARRAY['email'::text, 'sms'::text]))
);

CREATE TABLE IF NOT EXISTS public.call_fields (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  project_id uuid,
  field_key text NOT NULL,
  label text NOT NULL,
  field_type text NOT NULL,
  options jsonb DEFAULT '[]'::jsonb,
  is_required boolean DEFAULT false,
  is_active boolean DEFAULT true,
  sort_order integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  campaign_id uuid,
  is_displayed boolean DEFAULT true NOT NULL,
  is_editable boolean DEFAULT true NOT NULL,
  CONSTRAINT call_fields_pkey PRIMARY KEY (id),
  CONSTRAINT call_fields_field_type_check CHECK (field_type = ANY (ARRAY['text'::text, 'number'::text, 'select'::text, 'radio'::text, 'date'::text]))
);

CREATE TABLE IF NOT EXISTS public.project_fields (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  scope text NOT NULL,
  field_key text NOT NULL,
  field_label text NOT NULL,
  field_type text NOT NULL,
  options jsonb DEFAULT '[]'::jsonb NOT NULL,
  is_required boolean DEFAULT false NOT NULL,
  sort_order integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  campaign_id uuid,
  CONSTRAINT project_fields_pkey PRIMARY KEY (id),
  CONSTRAINT project_fields_field_type_check CHECK (field_type = ANY (ARRAY['text'::text, 'dropdown'::text, 'number'::text])),
  CONSTRAINT project_fields_scope_check CHECK (scope = ANY (ARRAY['lead'::text, 'call'::text]))
);

CREATE TABLE IF NOT EXISTS public.device_actions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  action_type text,
  lead_id text,
  project_id text,
  phone text,
  payload jsonb DEFAULT '{}'::jsonb NOT NULL,
  source_device_type text DEFAULT 'web'::text NOT NULL,
  target_device_type text DEFAULT 'mobile'::text NOT NULL,
  source_device_id text,
  status text DEFAULT 'pending'::text NOT NULL,
  error text,
  delivered_at timestamp with time zone,
  acted_at timestamp with time zone,
  expires_at timestamp with time zone DEFAULT (now() + '00:02:00'::interval) NOT NULL,
  CONSTRAINT device_actions_pkey PRIMARY KEY (id),
  CONSTRAINT device_actions_action_type_chk CHECK ((action_type IS NULL) OR (action_type = ANY (ARRAY['call'::text, 'sms'::text, 'whatsapp'::text, 'email'::text]))),
  CONSTRAINT device_actions_status_chk CHECK (status = ANY (ARRAY['pending'::text, 'delivered'::text, 'acknowledged'::text, 'completed'::text, 'failed'::text, 'expired'::text]))
);

CREATE TABLE IF NOT EXISTS public.device_calls (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id text,
  agent_id uuid NOT NULL,
  call_log_id text,
  lead_id text,
  device_call_id text NOT NULL,
  phone text NOT NULL,
  direction text,
  started_at timestamp with time zone,
  duration_seconds integer DEFAULT 0 NOT NULL,
  recording_path text,
  recording_mime text,
  recording_size bigint,
  recording_status text DEFAULT 'none'::text NOT NULL,
  device_info jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  project_id text,
  recording_error text,
  recording_attempts integer DEFAULT 0 NOT NULL,
  last_sync_at timestamp with time zone,
  storage_provider text DEFAULT 'supabase'::text NOT NULL,
  CONSTRAINT device_calls_pkey PRIMARY KEY (id),
  CONSTRAINT device_calls_recording_status_chk CHECK ((recording_status IS NULL) OR (recording_status = ANY (ARRAY['none'::text, 'pending'::text, 'uploaded'::text, 'failed'::text, 'not_found'::text, 'blocked_quota'::text])))
);

CREATE TABLE IF NOT EXISTS public.incoming_call_events (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  lead_id text,
  project_id text,
  phone_normalized text,
  caller_name text,
  campaign_name text,
  direction text DEFAULT 'inbound'::text NOT NULL,
  event_state text DEFAULT 'ringing'::text NOT NULL,
  android_call_id text,
  device_id text,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  expires_at timestamp with time zone DEFAULT (now() + '00:05:00'::interval) NOT NULL,
  CONSTRAINT incoming_call_events_pkey PRIMARY KEY (id),
  CONSTRAINT incoming_call_events_direction_chk CHECK (direction = ANY (ARRAY['inbound'::text, 'outbound'::text])),
  CONSTRAINT incoming_call_events_state_chk CHECK (event_state = ANY (ARRAY['ringing'::text, 'answered'::text, 'ended'::text, 'missed'::text, 'dismissed'::text]))
);

CREATE TABLE IF NOT EXISTS public.mobile_devices (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id text NOT NULL,
  tenant_id text,
  install_id text NOT NULL,
  token_hash text NOT NULL,
  label text,
  app_version text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  last_used_at timestamp with time zone,
  revoked_at timestamp with time zone,
  device_type text DEFAULT 'mobile'::text NOT NULL,
  device_name text,
  fcm_token text,
  fcm_token_updated_at timestamp with time zone,
  last_seen_at timestamp with time zone,
  CONSTRAINT mobile_devices_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.license_periods (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  seat_count integer NOT NULL,
  starts_at timestamp with time zone DEFAULT now() NOT NULL,
  ends_at timestamp with time zone,
  reason text,
  changed_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT license_periods_pkey PRIMARY KEY (id),
  CONSTRAINT license_periods_seat_count_check CHECK (seat_count >= 0)
);

CREATE TABLE IF NOT EXISTS public.tenant_kyc (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  legal_name text,
  pan_number text NOT NULL,
  gstin text,
  document_path text,
  document_name text,
  document_type text,
  status text DEFAULT 'submitted'::text NOT NULL,
  updated_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT tenant_kyc_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.tenant_storage (
  tenant_id text NOT NULL,
  quota_bytes bigint DEFAULT 104857600 NOT NULL,
  retention_days integer DEFAULT 7 NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT tenant_storage_pkey PRIMARY KEY (tenant_id)
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  created_by uuid,
  gateway text DEFAULT 'bank_transfer'::text NOT NULL,
  gateway_order_id text,
  gateway_payment_id text,
  plan_code text NOT NULL,
  seats_added integer NOT NULL,
  duration_days integer DEFAULT 30 NOT NULL,
  amount integer NOT NULL,
  currency text DEFAULT 'INR'::text NOT NULL,
  status text DEFAULT 'paid'::text NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
  paid_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  proof_path text,
  proof_name text,
  proof_type text,
  pan_number text,
  gstin text,
  CONSTRAINT transactions_pkey PRIMARY KEY (id),
  CONSTRAINT transactions_amount_check CHECK (amount >= 0),
  CONSTRAINT transactions_duration_days_check CHECK (duration_days > 0),
  CONSTRAINT transactions_seats_added_check CHECK (seats_added > 0)
);

CREATE TABLE IF NOT EXISTS public.user_sessions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  tenant_id uuid,
  device_type text NOT NULL,
  device_id text NOT NULL,
  device_name text,
  token_hash text NOT NULL,
  fcm_token text,
  enforce_single boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
  revoked_at timestamp with time zone,
  revoke_reason text,
  CONSTRAINT user_sessions_pkey PRIMARY KEY (id),
  CONSTRAINT user_sessions_device_type_check CHECK (device_type = ANY (ARRAY['web'::text, 'mobile'::text]))
);

CREATE TABLE IF NOT EXISTS public.user_session_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  tenant_id uuid,
  role text NOT NULL,
  session_token text NOT NULL,
  device_info text,
  ip_address text,
  status text DEFAULT 'active'::text NOT NULL,
  logged_in_at timestamp with time zone DEFAULT now() NOT NULL,
  last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
  ended_at timestamp with time zone,
  end_reason text,
  logout_reason text,
  device_type text DEFAULT 'web'::text NOT NULL,
  device_id text,
  device_name text,
  fcm_token text,
  single_session_enforced boolean DEFAULT false NOT NULL,
  CONSTRAINT user_session_logs_pkey PRIMARY KEY (id),
  CONSTRAINT user_session_logs_device_type_chk CHECK (device_type = ANY (ARRAY['web'::text, 'mobile'::text]))
);

CREATE TABLE IF NOT EXISTS public.admin_activity_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid,
  actor_id uuid,
  actor_name text,
  actor_email text,
  actor_role text,
  category text NOT NULL,
  action text NOT NULL,
  entity_type text,
  entity_id text,
  entity_name text,
  details jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT admin_activity_logs_pkey PRIMARY KEY (id)
);

-- Columns added after the first release (CREATE TABLE IF NOT EXISTS does not add columns to existing tables)
ALTER TABLE public.campaign_email_templates    ADD COLUMN IF NOT EXISTS campaign_id uuid;
ALTER TABLE public.campaign_sms_templates      ADD COLUMN IF NOT EXISTS campaign_id uuid;
ALTER TABLE public.campaign_whatsapp_templates ADD COLUMN IF NOT EXISTS campaign_id uuid;
UPDATE public.campaign_email_templates    SET campaign_id = project_id WHERE campaign_id IS NULL;
UPDATE public.campaign_sms_templates      SET campaign_id = project_id WHERE campaign_id IS NULL;
UPDATE public.campaign_whatsapp_templates SET campaign_id = project_id WHERE campaign_id IS NULL;

-- RLS helper functions used by the policies below.
-- Created ONLY if missing, so an existing database keeps its own versions untouched.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'current_user_role') THEN
    CREATE FUNCTION public.current_user_role() RETURNS text
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
      $f$ SELECT role FROM public.profiles WHERE id = auth.uid() $f$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'current_user_tenant_id') THEN
    CREATE FUNCTION public.current_user_tenant_id() RETURNS uuid
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
      $f$ SELECT tenant_id FROM public.profiles WHERE id = auth.uid() $f$;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public' AND p.proname = 'crm_auth_tenant_id') THEN
    CREATE FUNCTION public.crm_auth_tenant_id() RETURNS text
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
      $f$ SELECT tenant_id::text FROM public.profiles WHERE id = auth.uid() $f$;
  END IF;
END $$;

-- Foreign Keys
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tenants_updated_by_fkey' AND conrelid = 'public.tenants'::regclass) THEN
    ALTER TABLE public.tenants ADD CONSTRAINT tenants_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_id_fkey' AND conrelid = 'public.profiles'::regclass) THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_reports_to_fkey' AND conrelid = 'public.profiles'::regclass) THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_reports_to_fkey FOREIGN KEY (reports_to) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_tenant_id_fkey' AND conrelid = 'public.profiles'::regclass) THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projects_created_by_fkey' AND conrelid = 'public.projects'::regclass) THEN
    ALTER TABLE public.projects ADD CONSTRAINT projects_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projects_tenant_id_fkey' AND conrelid = 'public.projects'::regclass) THEN
    ALTER TABLE public.projects ADD CONSTRAINT projects_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dispositions_project_id_fkey' AND conrelid = 'public.dispositions'::regclass) THEN
    ALTER TABLE public.dispositions ADD CONSTRAINT dispositions_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dispositions_tenant_id_fkey' AND conrelid = 'public.dispositions'::regclass) THEN
    ALTER TABLE public.dispositions ADD CONSTRAINT dispositions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_assigned_to_fkey' AND conrelid = 'public.leads'::regclass) THEN
    ALTER TABLE public.leads ADD CONSTRAINT leads_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public.profiles(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_created_by_fkey' AND conrelid = 'public.leads'::regclass) THEN
    ALTER TABLE public.leads ADD CONSTRAINT leads_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_project_id_fkey' AND conrelid = 'public.leads'::regclass) THEN
    ALTER TABLE public.leads ADD CONSTRAINT leads_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_tenant_id_fkey' AND conrelid = 'public.leads'::regclass) THEN
    ALTER TABLE public.leads ADD CONSTRAINT leads_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'call_logs_agent_id_fkey' AND conrelid = 'public.call_logs'::regclass) THEN
    ALTER TABLE public.call_logs ADD CONSTRAINT call_logs_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.profiles(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'call_logs_disposition_id_fkey' AND conrelid = 'public.call_logs'::regclass) THEN
    ALTER TABLE public.call_logs ADD CONSTRAINT call_logs_disposition_id_fkey FOREIGN KEY (disposition_id) REFERENCES public.dispositions(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'call_logs_lead_id_fkey' AND conrelid = 'public.call_logs'::regclass) THEN
    ALTER TABLE public.call_logs ADD CONSTRAINT call_logs_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'call_logs_project_id_fkey' AND conrelid = 'public.call_logs'::regclass) THEN
    ALTER TABLE public.call_logs ADD CONSTRAINT call_logs_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'call_logs_tenant_id_fkey' AND conrelid = 'public.call_logs'::regclass) THEN
    ALTER TABLE public.call_logs ADD CONSTRAINT call_logs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'follow_ups_agent_id_fkey' AND conrelid = 'public.follow_ups'::regclass) THEN
    ALTER TABLE public.follow_ups ADD CONSTRAINT follow_ups_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.profiles(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'follow_ups_call_log_id_fkey' AND conrelid = 'public.follow_ups'::regclass) THEN
    ALTER TABLE public.follow_ups ADD CONSTRAINT follow_ups_call_log_id_fkey FOREIGN KEY (call_log_id) REFERENCES public.call_logs(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'follow_ups_lead_id_fkey' AND conrelid = 'public.follow_ups'::regclass) THEN
    ALTER TABLE public.follow_ups ADD CONSTRAINT follow_ups_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'follow_ups_project_id_fkey' AND conrelid = 'public.follow_ups'::regclass) THEN
    ALTER TABLE public.follow_ups ADD CONSTRAINT follow_ups_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'follow_ups_tenant_id_fkey' AND conrelid = 'public.follow_ups'::regclass) THEN
    ALTER TABLE public.follow_ups ADD CONSTRAINT follow_ups_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'call_fields_tenant_id_fkey' AND conrelid = 'public.call_fields'::regclass) THEN
    ALTER TABLE public.call_fields ADD CONSTRAINT call_fields_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'project_fields_project_id_fkey' AND conrelid = 'public.project_fields'::regclass) THEN
    ALTER TABLE public.project_fields ADD CONSTRAINT project_fields_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'project_fields_tenant_id_fkey' AND conrelid = 'public.project_fields'::regclass) THEN
    ALTER TABLE public.project_fields ADD CONSTRAINT project_fields_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'license_periods_changed_by_fkey' AND conrelid = 'public.license_periods'::regclass) THEN
    ALTER TABLE public.license_periods ADD CONSTRAINT license_periods_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES public.profiles(id);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'license_periods_tenant_id_fkey' AND conrelid = 'public.license_periods'::regclass) THEN
    ALTER TABLE public.license_periods ADD CONSTRAINT license_periods_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tenant_kyc_tenant_id_fkey' AND conrelid = 'public.tenant_kyc'::regclass) THEN
    ALTER TABLE public.tenant_kyc ADD CONSTRAINT tenant_kyc_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'transactions_created_by_fkey' AND conrelid = 'public.transactions'::regclass) THEN
    ALTER TABLE public.transactions ADD CONSTRAINT transactions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'transactions_tenant_id_fkey' AND conrelid = 'public.transactions'::regclass) THEN
    ALTER TABLE public.transactions ADD CONSTRAINT transactions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_sessions_user_id_fkey' AND conrelid = 'public.user_sessions'::regclass) THEN
    ALTER TABLE public.user_sessions ADD CONSTRAINT user_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_session_logs_user_id_fkey' AND conrelid = 'public.user_session_logs'::regclass) THEN
    ALTER TABLE public.user_session_logs ADD CONSTRAINT user_session_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Indexes
CREATE UNIQUE INDEX IF NOT EXISTS tenants_tenant_code_key ON public.tenants USING btree (tenant_code);
CREATE INDEX IF NOT EXISTS idx_profiles_reports_to ON public.profiles USING btree (reports_to);
CREATE INDEX IF NOT EXISTS idx_profiles_tenant ON public.profiles USING btree (tenant_id);
CREATE INDEX IF NOT EXISTS idx_profiles_tenant_reports_to ON public.profiles USING btree (tenant_id, reports_to);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_key ON public.profiles USING btree (email);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_user_id_unique_idx ON public.profiles USING btree (lower(TRIM(BOTH FROM user_id)));
CREATE INDEX IF NOT EXISTS idx_projects_tenant ON public.projects USING btree (tenant_id);
CREATE INDEX IF NOT EXISTS idx_projects_tenant_status ON public.projects USING btree (tenant_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS dispositions_project_id_name_key ON public.dispositions USING btree (project_id, name);
CREATE INDEX IF NOT EXISTS idx_dispositions_campaign_id ON public.dispositions USING btree (campaign_id);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON public.leads USING btree (assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_campaign_id ON public.leads USING btree (campaign_id);
CREATE INDEX IF NOT EXISTS idx_leads_campaign_phone ON public.leads USING btree (project_id, phone);
CREATE INDEX IF NOT EXISTS idx_leads_created_by ON public.leads USING btree (created_by);
CREATE INDEX IF NOT EXISTS idx_leads_project_status ON public.leads USING btree (project_id, call_status);
CREATE INDEX IF NOT EXISTS idx_leads_project_unassigned ON public.leads USING btree (project_id) WHERE (assigned_to IS NULL);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_assigned ON public.leads USING btree (tenant_id, assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_created ON public.leads USING btree (tenant_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_followup ON public.leads USING btree (tenant_id, follow_up_at) WHERE (follow_up_at IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_phone ON public.leads USING btree (tenant_id, phone);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_project ON public.leads USING btree (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_project_status ON public.leads USING btree (tenant_id, project_id, status);
CREATE INDEX IF NOT EXISTS leads_lead_origin_idx ON public.leads USING btree (tenant_id, lead_origin);
CREATE INDEX IF NOT EXISTS leads_phones_gin ON public.leads USING gin (phones_normalized);
CREATE INDEX IF NOT EXISTS leads_tenant_phone_norm ON public.leads USING btree (tenant_id, phone_normalized);
CREATE INDEX IF NOT EXISTS leads_tenant_phone_norm_idx ON public.leads USING btree (tenant_id, phone_normalized);
CREATE UNIQUE INDEX IF NOT EXISTS call_logs_android_call_uniq ON public.call_logs USING btree (tenant_id, agent_id, android_call_id);
CREATE UNIQUE INDEX IF NOT EXISTS call_logs_android_uniq ON public.call_logs USING btree (agent_id, android_call_id);
CREATE INDEX IF NOT EXISTS call_logs_lead_recent ON public.call_logs USING btree (lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS call_logs_tenant_agent_created_idx ON public.call_logs USING btree (tenant_id, agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_agent_created ON public.call_logs USING btree (agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_external_id ON public.call_logs USING btree (external_call_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_lead_created ON public.call_logs USING btree (lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_project ON public.call_logs USING btree (project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_tenant_created ON public.call_logs USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_tenant_project_created ON public.call_logs USING btree (tenant_id, project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_calls_tenant_created ON public.calls USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_follow_ups_agent_schedule ON public.follow_ups USING btree (agent_id, status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_campaign_email_templates_tenant_project ON public.campaign_email_templates USING btree (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS idx_campaign_forms_campaign_id ON public.campaign_forms USING btree (campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_import_logs_project ON public.campaign_import_logs USING btree (project_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS campaign_members_project_user_unique_idx ON public.campaign_members USING btree (project_id, user_id);
CREATE INDEX IF NOT EXISTS idx_campaign_members_project ON public.campaign_members USING btree (project_id);
CREATE INDEX IF NOT EXISTS idx_campaign_members_tenant_user ON public.campaign_members USING btree (tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_campaign_members_user ON public.campaign_members USING btree (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_campaign_members_project_user ON public.campaign_members USING btree (project_id, user_id) WHERE ((project_id IS NOT NULL) AND (user_id IS NOT NULL));
CREATE INDEX IF NOT EXISTS idx_campaign_rules_campaign_id ON public.campaign_rules USING btree (campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_sms_templates_tenant_project ON public.campaign_sms_templates USING btree (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS campaign_statuses_campaign_idx ON public.campaign_statuses USING btree (campaign_id);
CREATE INDEX IF NOT EXISTS campaign_statuses_project_idx ON public.campaign_statuses USING btree (project_id);
CREATE INDEX IF NOT EXISTS campaign_statuses_tenant_idx ON public.campaign_statuses USING btree (tenant_id);
CREATE INDEX IF NOT EXISTS idx_campaign_email_templates_campaign_id ON public.campaign_email_templates USING btree (campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_sms_templates_campaign_id ON public.campaign_sms_templates USING btree (campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_whatsapp_templates_campaign_id ON public.campaign_whatsapp_templates USING btree (campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_whatsapp_templates_project ON public.campaign_whatsapp_templates USING btree (project_id);
CREATE INDEX IF NOT EXISTS idx_campaign_whatsapp_templates_tenant_project ON public.campaign_whatsapp_templates USING btree (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS idx_wa_templates_tenant_project ON public.campaign_whatsapp_templates USING btree (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS channel_send_logs_tenant_created_idx ON public.channel_send_logs USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_channel_send_logs_tenant_created ON public.channel_send_logs USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_fields_campaign_id ON public.call_fields USING btree (campaign_id);
CREATE UNIQUE INDEX IF NOT EXISTS project_fields_project_id_scope_field_key_key ON public.project_fields USING btree (project_id, scope, field_key);
CREATE INDEX IF NOT EXISTS device_actions_tenant_idx ON public.device_actions USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS device_actions_user_status_idx ON public.device_actions USING btree (user_id, status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS device_calls_agent_id_device_call_id_key ON public.device_calls USING btree (agent_id, device_call_id);
CREATE INDEX IF NOT EXISTS device_calls_call_log_idx ON public.device_calls USING btree (call_log_id);
CREATE INDEX IF NOT EXISTS device_calls_lead_idx ON public.device_calls USING btree (lead_id);
CREATE INDEX IF NOT EXISTS device_calls_log_idx ON public.device_calls USING btree (call_log_id);
CREATE INDEX IF NOT EXISTS device_calls_tenant_agent_started_idx ON public.device_calls USING btree (tenant_id, agent_id, started_at DESC);
CREATE INDEX IF NOT EXISTS device_calls_tenant_idx ON public.device_calls USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS device_calls_tenant_status_idx ON public.device_calls USING btree (tenant_id, recording_status);
CREATE INDEX IF NOT EXISTS device_calls_unlinked_idx ON public.device_calls USING btree (tenant_id, created_at DESC) WHERE (call_log_id IS NULL);
CREATE UNIQUE INDEX IF NOT EXISTS incoming_call_events_android_uniq ON public.incoming_call_events USING btree (user_id, android_call_id);
CREATE INDEX IF NOT EXISTS incoming_call_events_user_idx ON public.incoming_call_events USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS mobile_devices_install_idx ON public.mobile_devices USING btree (install_id) WHERE (revoked_at IS NULL);
CREATE UNIQUE INDEX IF NOT EXISTS mobile_devices_token_hash_key ON public.mobile_devices USING btree (token_hash);
CREATE INDEX IF NOT EXISTS mobile_devices_user_active_idx ON public.mobile_devices USING btree (user_id) WHERE (revoked_at IS NULL);
CREATE INDEX IF NOT EXISTS mobile_devices_user_idx ON public.mobile_devices USING btree (user_id) WHERE (revoked_at IS NULL);
CREATE INDEX IF NOT EXISTS idx_license_periods_tenant_window ON public.license_periods USING btree (tenant_id, starts_at, ends_at);
CREATE UNIQUE INDEX IF NOT EXISTS tenant_kyc_tenant_id_key ON public.tenant_kyc USING btree (tenant_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status_created ON public.transactions USING btree (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_tenant_status_created ON public.transactions USING btree (tenant_id, status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS transactions_gateway_order_id_key ON public.transactions USING btree (gateway_order_id);
CREATE UNIQUE INDEX IF NOT EXISTS transactions_gateway_payment_id_key ON public.transactions USING btree (gateway_payment_id);
CREATE INDEX IF NOT EXISTS user_sessions_active ON public.user_sessions USING btree (user_id) WHERE (revoked_at IS NULL);
CREATE UNIQUE INDEX IF NOT EXISTS user_sessions_one_per_type ON public.user_sessions USING btree (user_id, device_type) WHERE ((revoked_at IS NULL) AND enforce_single);
CREATE UNIQUE INDEX IF NOT EXISTS user_sessions_token_hash_key ON public.user_sessions USING btree (token_hash);
CREATE INDEX IF NOT EXISTS idx_session_logs_tenant_login ON public.user_session_logs USING btree (tenant_id, logged_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_session_logs_token ON public.user_session_logs USING btree (session_token);
CREATE INDEX IF NOT EXISTS idx_user_session_logs_user_id ON public.user_session_logs USING btree (user_id, logged_in_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS user_session_logs_one_active_per_type ON public.user_session_logs USING btree (user_id, device_type) WHERE ((status = 'active'::text) AND single_session_enforced);
CREATE INDEX IF NOT EXISTS user_session_logs_user_active_idx ON public.user_session_logs USING btree (user_id, device_type, last_seen_at DESC) WHERE (status = 'active'::text);
CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_actor_id ON public.admin_activity_logs USING btree (actor_id);
CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_category ON public.admin_activity_logs USING btree (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_category_created ON public.admin_activity_logs USING btree (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_tenant_created ON public.admin_activity_logs USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_activity_tenant_created ON public.admin_activity_logs USING btree (tenant_id, created_at DESC);

-- Row Level Security (RLS) & Policies
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super_admin_all_tenants" ON public.tenants;
CREATE POLICY "super_admin_all_tenants" ON public.tenants FOR ALL TO public USING ((current_user_role() = 'super_admin'::text)) WITH CHECK ((current_user_role() = 'super_admin'::text));
DROP POLICY IF EXISTS "tenant_users_read_own_tenant" ON public.tenants;
CREATE POLICY "tenant_users_read_own_tenant" ON public.tenants FOR SELECT TO public USING ((id = current_user_tenant_id()));
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile" ON public.profiles FOR SELECT TO "authenticated" USING ((auth.uid() = id));
DROP POLICY IF EXISTS "super_admin_all_profiles" ON public.profiles;
CREATE POLICY "super_admin_all_profiles" ON public.profiles FOR ALL TO public USING ((current_user_role() = 'super_admin'::text)) WITH CHECK ((current_user_role() = 'super_admin'::text));
DROP POLICY IF EXISTS "tenant_admin_manage_tenant_profiles" ON public.profiles;
CREATE POLICY "tenant_admin_manage_tenant_profiles" ON public.profiles FOR ALL TO public USING (((current_user_role() = 'tenant_admin'::text) AND (tenant_id = current_user_tenant_id()))) WITH CHECK (((current_user_role() = 'tenant_admin'::text) AND (tenant_id = current_user_tenant_id())));
DROP POLICY IF EXISTS "tenant_admins_update_tenant_profiles" ON public.profiles;
CREATE POLICY "tenant_admins_update_tenant_profiles" ON public.profiles FOR UPDATE TO public USING (((auth.uid() = id) OR (EXISTS ( SELECT 1
   FROM profiles actor
  WHERE ((actor.id = auth.uid()) AND (actor.is_active IS DISTINCT FROM false) AND (actor.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'tenant_admin'::text, 'supervisor'::text, 'manager'::text])) AND ((actor.role = 'super_admin'::text) OR (actor.tenant_id = profiles.tenant_id))))))) WITH CHECK (((auth.uid() = id) OR (EXISTS ( SELECT 1
   FROM profiles actor
  WHERE ((actor.id = auth.uid()) AND (actor.is_active IS DISTINCT FROM false) AND (actor.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'tenant_admin'::text, 'supervisor'::text, 'manager'::text])) AND ((actor.role = 'super_admin'::text) OR (actor.tenant_id = profiles.tenant_id)))))));
DROP POLICY IF EXISTS "tenant_users_read_same_tenant_profiles" ON public.profiles;
CREATE POLICY "tenant_users_read_same_tenant_profiles" ON public.profiles FOR SELECT TO public USING ((tenant_id = current_user_tenant_id()));
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super_admin_all_projects" ON public.projects;
CREATE POLICY "super_admin_all_projects" ON public.projects FOR ALL TO public USING ((current_user_role() = 'super_admin'::text)) WITH CHECK ((current_user_role() = 'super_admin'::text));
DROP POLICY IF EXISTS "tenant_all_projects" ON public.projects;
CREATE POLICY "tenant_all_projects" ON public.projects FOR ALL TO public USING ((tenant_id = current_user_tenant_id())) WITH CHECK ((tenant_id = current_user_tenant_id()));
ALTER TABLE public.dispositions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super_admin_all_dispositions" ON public.dispositions;
CREATE POLICY "super_admin_all_dispositions" ON public.dispositions FOR ALL TO public USING ((current_user_role() = 'super_admin'::text)) WITH CHECK ((current_user_role() = 'super_admin'::text));
DROP POLICY IF EXISTS "tenant_all_dispositions" ON public.dispositions;
CREATE POLICY "tenant_all_dispositions" ON public.dispositions FOR ALL TO public USING ((tenant_id = current_user_tenant_id())) WITH CHECK ((tenant_id = current_user_tenant_id()));
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super_admin_all_leads" ON public.leads;
CREATE POLICY "super_admin_all_leads" ON public.leads FOR ALL TO public USING ((current_user_role() = 'super_admin'::text)) WITH CHECK ((current_user_role() = 'super_admin'::text));
DROP POLICY IF EXISTS "tenant_all_leads" ON public.leads;
CREATE POLICY "tenant_all_leads" ON public.leads FOR ALL TO public USING ((tenant_id = current_user_tenant_id())) WITH CHECK ((tenant_id = current_user_tenant_id()));
ALTER TABLE public.call_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super_admin_all_call_logs" ON public.call_logs;
CREATE POLICY "super_admin_all_call_logs" ON public.call_logs FOR ALL TO public USING ((current_user_role() = 'super_admin'::text)) WITH CHECK ((current_user_role() = 'super_admin'::text));
DROP POLICY IF EXISTS "tenant_all_call_logs" ON public.call_logs;
CREATE POLICY "tenant_all_call_logs" ON public.call_logs FOR ALL TO public USING ((tenant_id = current_user_tenant_id())) WITH CHECK ((tenant_id = current_user_tenant_id()));
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super_admin_all_follow_ups" ON public.follow_ups;
CREATE POLICY "super_admin_all_follow_ups" ON public.follow_ups FOR ALL TO public USING ((current_user_role() = 'super_admin'::text)) WITH CHECK ((current_user_role() = 'super_admin'::text));
DROP POLICY IF EXISTS "tenant_all_follow_ups" ON public.follow_ups;
CREATE POLICY "tenant_all_follow_ups" ON public.follow_ups FOR ALL TO public USING ((tenant_id = current_user_tenant_id())) WITH CHECK ((tenant_id = current_user_tenant_id()));
ALTER TABLE public.campaign_whatsapp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_send_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_fields ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super_admin_all_project_fields" ON public.project_fields;
CREATE POLICY "super_admin_all_project_fields" ON public.project_fields FOR ALL TO public USING ((current_user_role() = 'super_admin'::text)) WITH CHECK ((current_user_role() = 'super_admin'::text));
DROP POLICY IF EXISTS "tenant_all_project_fields" ON public.project_fields;
CREATE POLICY "tenant_all_project_fields" ON public.project_fields FOR ALL TO public USING ((tenant_id = current_user_tenant_id())) WITH CHECK ((tenant_id = current_user_tenant_id()));
ALTER TABLE public.device_actions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "device_actions_insert_own" ON public.device_actions;
CREATE POLICY "device_actions_insert_own" ON public.device_actions FOR INSERT TO "authenticated" WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND ((tenant_id)::text = ( SELECT crm_auth_tenant_id() AS crm_auth_tenant_id)) AND (status = 'pending'::text) AND (source_device_type = 'web'::text)));
DROP POLICY IF EXISTS "device_actions_select_own" ON public.device_actions;
CREATE POLICY "device_actions_select_own" ON public.device_actions FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));
DROP POLICY IF EXISTS "device_actions_update_own" ON public.device_actions;
CREATE POLICY "device_actions_update_own" ON public.device_actions FOR UPDATE TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));
ALTER TABLE public.device_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incoming_call_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "incoming_call_events_select_own" ON public.incoming_call_events;
CREATE POLICY "incoming_call_events_select_own" ON public.incoming_call_events FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));
DROP POLICY IF EXISTS "incoming_call_events_update_own" ON public.incoming_call_events;
CREATE POLICY "incoming_call_events_update_own" ON public.incoming_call_events FOR UPDATE TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));
ALTER TABLE public.mobile_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_storage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role full access on admin_activity_logs" ON public.admin_activity_logs;
CREATE POLICY "Service role full access on admin_activity_logs" ON public.admin_activity_logs FOR ALL TO "service_role" USING (true) WITH CHECK (true);

-- Step 4: log of license expiry reminder emails (one row per attempt)
CREATE TABLE IF NOT EXISTS public.license_expiry_reminders (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  tenant_id uuid NOT NULL,
  license_period_id uuid NOT NULL,
  sent_to text,
  copy_sent_to text,
  status text NOT NULL,            -- 'sent' | 'failed'
  error text,
  expires_at timestamp with time zone,
  sent_by uuid,
  sent_by_name text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT license_expiry_reminders_pkey PRIMARY KEY (id),
  CONSTRAINT license_expiry_reminders_status_check CHECK (status = ANY (ARRAY['sent'::text, 'failed'::text])),
  CONSTRAINT license_expiry_reminders_tenant_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE,
  CONSTRAINT license_expiry_reminders_period_fkey FOREIGN KEY (license_period_id) REFERENCES public.license_periods(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_license_expiry_reminders_period
  ON public.license_expiry_reminders USING btree (license_period_id, created_at DESC);

ALTER TABLE public.license_expiry_reminders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "super_admin_all_license_expiry_reminders" ON public.license_expiry_reminders;
CREATE POLICY "super_admin_all_license_expiry_reminders" ON public.license_expiry_reminders
  FOR ALL TO public
  USING ((current_user_role() = 'super_admin'::text))
  WITH CHECK ((current_user_role() = 'super_admin'::text));

-- One row per reminder email attempt, per license period and "days left" stage (5..1).
create table if not exists public.license_expiry_reminder_log (
  id uuid default gen_random_uuid() primary key,
  license_period_id uuid not null,
  tenant_id uuid not null,
  stage integer not null check (stage between 1 and 5),
  mode text not null default 'manual' check (mode in ('manual','auto')),
  status text not null default 'sending' check (status in ('sending','sent','failed')),
  to_email text,
  error text,
  ends_at timestamptz,
  sent_by uuid,
  sent_by_name text,
  created_at timestamptz not null default now()
);

-- Only one live (sending/sent) reminder per license per stage => no duplicate on the same day.
create unique index if not exists license_expiry_reminder_log_one_per_stage
  on public.license_expiry_reminder_log (license_period_id, stage)
  where status in ('sending','sent');

create index if not exists idx_license_expiry_reminder_log_tenant
  on public.license_expiry_reminder_log (tenant_id, created_at desc);

alter table public.license_expiry_reminder_log enable row level security;
-- No policies: only the service role (our API) can read/write.

-- Step 5a: transaction date (see supabase/migrations/20261219_02_transaction_date.sql)
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS transaction_date timestamptz;
UPDATE public.transactions SET transaction_date = COALESCE(paid_at, created_at) WHERE transaction_date IS NULL;

-- Step 6a: coupons (see supabase/migrations/20261219_03_coupons.sql)
-- Step 6a: coupons (Super Admin creates them; tenants enter a code on the payment request form).

-- An earlier experiment left these two functions behind. Remove them (any signature), then recreate release_coupon below.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('redeem_coupon', 'release_coupon')
  loop
    execute 'drop function if exists ' || r.sig || ' cascade';
  end loop;
end $$;

create table if not exists public.coupons (
  id uuid default gen_random_uuid() primary key,
  code text not null,
  created_at timestamptz not null default now()
);
alter table public.coupons add column if not exists description text;
alter table public.coupons add column if not exists discount_type text not null default 'percent';   -- percent only for now
alter table public.coupons add column if not exists value numeric not null default 0;                -- percent off (1-100)
alter table public.coupons add column if not exists valid_from timestamptz;
alter table public.coupons add column if not exists valid_till timestamptz;
alter table public.coupons add column if not exists max_discount_rupees integer;                      -- cap on the discount, null = no cap
alter table public.coupons add column if not exists max_uses integer;                                 -- null = unlimited
alter table public.coupons add column if not exists one_per_tenant boolean not null default true;
alter table public.coupons add column if not exists tenant_id uuid references public.tenants(id) on delete cascade; -- null = any tenant
alter table public.coupons add column if not exists active boolean not null default true;
alter table public.coupons add column if not exists created_by uuid;
create unique index if not exists coupons_code_upper_uidx on public.coupons (upper(code));

create table if not exists public.coupon_redemptions (
  id uuid default gen_random_uuid() primary key,
  created_at timestamptz not null default now()
);
alter table public.coupon_redemptions add column if not exists coupon_id uuid not null references public.coupons(id) on delete cascade;
alter table public.coupon_redemptions add column if not exists tenant_id uuid not null references public.tenants(id) on delete cascade;
alter table public.coupon_redemptions add column if not exists transaction_id uuid references public.transactions(id) on delete set null;
alter table public.coupon_redemptions add column if not exists code text;
alter table public.coupon_redemptions add column if not exists discount_paise integer not null default 0;
alter table public.coupon_redemptions add column if not exists extra_days integer not null default 0;
alter table public.coupon_redemptions add column if not exists extra_users integer not null default 0;
alter table public.coupon_redemptions add column if not exists status text not null default 'applied';  -- applied | cancelled
create index if not exists idx_coupon_redemptions_coupon on public.coupon_redemptions (coupon_id, status);
create index if not exists idx_coupon_redemptions_tx on public.coupon_redemptions (transaction_id);

alter table public.coupons enable row level security;
drop policy if exists "super_admin_all_coupons" on public.coupons;
create policy "super_admin_all_coupons" on public.coupons
  for all to public
  using (current_user_role() = 'super_admin'::text)
  with check (current_user_role() = 'super_admin'::text);

alter table public.coupon_redemptions enable row level security;
drop policy if exists "super_admin_all_coupon_redemptions" on public.coupon_redemptions;
create policy "super_admin_all_coupon_redemptions" on public.coupon_redemptions
  for all to public
  using (current_user_role() = 'super_admin'::text)
  with check (current_user_role() = 'super_admin'::text);

-- Called when a payment is declined: gives the coupon use back.
create or replace function public.release_coupon(p_transaction_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.coupon_redemptions set status = 'cancelled'
  where transaction_id = p_transaction_id and status = 'applied';
$$;

-- ===== 20261224_01_sync_missing_tables =====
-- =============================================================================
-- CallLead: bring the NEW Supabase project in line with the OLD one.
-- Adds 8 tables that were missing from supabase/schema.sql, plus all database
-- functions and triggers. Safe to run more than once (every step is IF NOT EXISTS
-- or drop-and-recreate). Run in: Supabase > SQL Editor of the NEW project.
-- Row Level Security (RLS) is switched ON for every new table (do not skip it).
-- =============================================================================

set check_function_bodies = false;

-- ---------- 1. Functions ----------
CREATE OR REPLACE FUNCTION public.chat_pick_agent(p_tenant uuid, p_project uuid, p_conversation uuid DEFAULT NULL::uuid, p_exclude uuid[] DEFAULT '{}'::uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_agent uuid;
  v_max integer;
  v_roles text[];
begin
  perform pg_advisory_xact_lock(hashtext('chat_pick:' || p_tenant::text));
  select s.max_open_chats, s.eligible_roles into v_max, v_roles from public.chat_settings s where s.tenant_id = p_tenant;
  v_max := coalesce(v_max, 3);
  v_roles := coalesce(nullif(v_roles, '{}'::text[]), array['agent','team_leader','team_lead','supervisor']);
  -- Compare roles in lower case on both sides ("Agent" in the settings must still match role "agent").
  select coalesce(array_agg(lower(btrim(x))), '{}'::text[]) into v_roles from unnest(v_roles) x;

  select c.user_id into v_agent from (
    select pr.user_id, pr.last_assigned_at,
      (select count(*) from public.chat_conversations cv
        where cv.assigned_to = pr.user_id and cv.ended_at is null and cv.status not in ('ended','closed')) as open_count
    from public.chat_agent_presence pr
    join public.profiles p on p.id = pr.user_id
    where pr.tenant_id = p_tenant
      and pr.is_available
      -- Laptop: must have checked in within 2 minutes. Phone app: Android pauses the app screen when the phone is locked or
      -- another app is open, so check-ins stop. An agent with a live app login stays eligible for 30 minutes after the last
      -- check-in, and the push notification wakes them when a chat arrives.
      and (pr.last_seen_at > now() - interval '120 seconds'
           or (pr.last_seen_at > now() - interval '30 minutes'
               and exists (select 1 from public.user_session_logs ms
                           where ms.user_id = pr.user_id and ms.status = 'active' and ms.device_type = 'mobile')))
      and p.tenant_id = p_tenant and coalesce(p.is_active, true) and lower(coalesce(p.status, 'active')) = 'active'
      and lower(p.role) = any (v_roles)
      and not (pr.user_id = any (coalesce(p_exclude, '{}')))
      and exists (select 1 from public.campaign_members m
                  where m.user_id = pr.user_id and (m.project_id = p_project or m.campaign_id = p_project))
      -- A live login on the laptop (web) OR on the Android app (mobile) counts. Agents working from the app were
      -- never picked before, because only "web" sessions were accepted.
      and exists (select 1 from public.user_session_logs s
                  where s.user_id = pr.user_id and s.status = 'active' and s.device_type in ('web','mobile'))
  ) c
  where c.open_count < v_max
  order by c.open_count asc, c.last_assigned_at asc nulls first, random()
  limit 1;

  if v_agent is null then return null; end if;

  update public.chat_agent_presence set last_assigned_at = now() where user_id = v_agent;
  if p_conversation is not null then
    update public.chat_conversations
       set assigned_to = v_agent, assigned_at = now(), status = 'assigned', updated_at = now()
     where id = p_conversation and tenant_id = p_tenant;
  end if;
  return v_agent;
end $function$
;

CREATE OR REPLACE FUNCTION public.crm_auth_tenant_id()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select tenant_id::text from public.profiles where id::text = auth.uid()::text
$function$
;

CREATE OR REPLACE FUNCTION public.crm_normalize_phone(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
AS $function$
  select case when length(d) >= 10 then right(d, 10) else null end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) s
$function$
;

CREATE OR REPLACE FUNCTION public.current_user_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select role from public.profiles where id = auth.uid();
$function$
;

CREATE OR REPLACE FUNCTION public.current_user_tenant_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select tenant_id from public.profiles where id = auth.uid();
$function$
;

CREATE OR REPLACE FUNCTION public.lead_phone_list(r jsonb)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  with src(v) as (
    values (r->'phone'), (r->'secondary_phones'),
           (r->'custom_fields'->'secondary_phones'),
           (r->'custom_fields'->'secondary_phone'),
           (r->'custom_fields'->'alternate_phone')
  ), flat(p) as (
    select e from src, lateral jsonb_array_elements_text(
      case jsonb_typeof(v) when 'array' then v
           when 'string' then jsonb_build_array(v)
           when 'number' then jsonb_build_array(v)
           else '[]'::jsonb end) e
  )
  select coalesce(array_agg(distinct public.norm_phone(p))
                  filter (where public.norm_phone(p) is not null), '{}')
  from flat
$function$
;

CREATE OR REPLACE FUNCTION public.leads_set_phone_normalized()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.phone_normalized := public.crm_normalize_phone(new.phone);
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.leads_set_phones()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.phones_normalized := public.lead_phone_list(to_jsonb(new));
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.norm_phone(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case when length(d) >= 10 then right(d, 10) end
  from (select regexp_replace(coalesce(p,''), '\D', '', 'g') as d) x
$function$
;

CREATE OR REPLACE FUNCTION public.prune_incoming_call_events()
 RETURNS integer
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH d AS (
    DELETE FROM public.incoming_call_events
    WHERE created_at < now() - interval '2 days'
    RETURNING 1
  )
  SELECT count(*)::int FROM d;
$function$
;

CREATE OR REPLACE FUNCTION public.purge_bridge_rows()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.device_actions set status = 'expired'
   where status in ('pending','delivered') and expires_at < now();
  delete from public.device_actions where created_at < now() - interval '2 days';
  delete from public.incoming_call_events where created_at < now() - interval '1 day';
$function$
;

CREATE OR REPLACE FUNCTION public.register_device_session(p_user_id uuid, p_device_type text, p_device_id text, p_device_name text, p_device_info text, p_ip text, p_fcm_token text DEFAULT NULL::text, p_enforce boolean DEFAULT true)
 RETURNS TABLE(session_token text, kicked_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_token  text := gen_random_uuid()::text;
  v_now    timestamptz := now();
  v_kicked int := 0;
  v_uid    text := p_user_id::text;
begin
  if p_device_type not in ('web','mobile') then
    raise exception 'device_type must be web or mobile';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_uid || ':' || p_device_type));

  if p_enforce then
    update public.user_session_logs
       set status = 'kicked_out', ended_at = v_now,
           end_reason = 'Superseded by new ' || p_device_type || ' login from '
                        || coalesce(p_device_name, p_device_info, 'unknown device')
     where user_id::text = v_uid and device_type = p_device_type and status = 'active';
    get diagnostics v_kicked = row_count;
  end if;

  insert into public.user_session_logs
    (user_id, tenant_id, role, session_token, device_info, ip_address, status,
     logged_in_at, last_seen_at, device_type, device_id, device_name, fcm_token,
     single_session_enforced)
  select p.id, p.tenant_id, lower(p.role), v_token, left(p_device_info, 300), p_ip, 'active',
         v_now, v_now, p_device_type, p_device_id, left(p_device_name, 120), p_fcm_token,
         p_enforce
    from public.profiles p where p.id::text = v_uid;

  if p_device_type = 'web' then
    update public.profiles
       set active_web_session_token = v_token, active_session_token = v_token,
           active_session_started_at = v_now, active_session_device = left(p_device_info, 300)
     where id::text = v_uid;
  else
    update public.profiles set active_mobile_session_token = v_token where id::text = v_uid;
    if p_device_id is not null then
      update public.mobile_devices
         set fcm_token = coalesce(p_fcm_token, fcm_token),
             fcm_token_updated_at = case when p_fcm_token is not null then v_now else fcm_token_updated_at end,
             device_name = coalesce(left(p_device_name, 120), device_name),
             last_seen_at = v_now
       where user_id::text = v_uid and install_id = p_device_id and revoked_at is null;
    end if;
  end if;

  return query select v_token, v_kicked;
end $function$
;

CREATE OR REPLACE FUNCTION public.register_user_session(p_user uuid, p_tenant uuid, p_type text, p_device_id text, p_device_name text, p_token_hash text, p_enforce boolean, p_fcm text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text || p_type));

  update user_sessions set revoked_at = now(), revoke_reason = 'superseded'
   where user_id = p_user and device_type = p_type and revoked_at is null
     and (p_enforce or device_id = p_device_id);

  -- a phone's push token belongs to whoever signed in last
  if p_fcm is not null then
    update user_sessions set fcm_token = null where fcm_token = p_fcm;
  end if;

  insert into user_sessions (user_id, tenant_id, device_type, device_id, device_name,
                             token_hash, enforce_single, fcm_token)
  values (p_user, p_tenant, p_type, p_device_id, p_device_name, p_token_hash, p_enforce, p_fcm)
  returning id into v_id;

  -- old phone's background-sync token must die too
  if p_type = 'mobile' and p_enforce and to_regclass('public.mobile_devices') is not null then
    update mobile_devices set revoked_at = now()
     where user_id::text = p_user::text and install_id <> p_device_id and revoked_at is null;
  end if;
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.release_coupon(p_transaction_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.coupon_redemptions set status = 'cancelled'
  where transaction_id = p_transaction_id and status = 'applied';
$function$
;

CREATE OR REPLACE FUNCTION public.sync_campaign_status_project_ids()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.project_id is null and new.campaign_id is not null then
    new.project_id := new.campaign_id;
  elsif new.campaign_id is null and new.project_id is not null then
    new.campaign_id := new.project_id;
  end if;
  new.updated_at := now();
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_lead_names()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.full_name is null and new.customer_name is not null then
    new.full_name := new.customer_name;
  elsif new.customer_name is null and new.full_name is not null then
    new.customer_name := new.full_name;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.tenant_recording_summary(p_tenant text, p_agent text DEFAULT NULL::text)
 RETURNS TABLE(agent_id text, state text, calls bigint, bytes bigint)
 LANGUAGE sql
 STABLE
AS $function$
  select d.agent_id::text, coalesce(d.recording_status, 'none'), count(*)::bigint,
         coalesce(sum(d.recording_size), 0)::bigint
  from public.device_calls d
  where d.tenant_id::text = p_tenant
    and (p_agent is null or d.agent_id::text = p_agent)
  group by 1, 2;
$function$
;

CREATE OR REPLACE FUNCTION public.tenant_recording_usage(p_tenant text)
 RETURNS TABLE(bytes bigint, files bigint)
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce(sum(recording_size), 0)::bigint, count(*)::bigint
  from public.device_calls
  where tenant_id::text = p_tenant
    and recording_path is not null
    and (recording_status = 'uploaded'
         or (recording_status = 'pending' and created_at > now() - interval '1 day'));
$function$
;

-- ---------- 2. Tables ----------
create table if not exists public.chat_agent_presence (user_id uuid not null, tenant_id uuid not null, is_available boolean not null default false, last_seen_at timestamp with time zone not null default now(), last_assigned_at timestamp with time zone);
create table if not exists public.chat_conversations (id uuid not null default gen_random_uuid(), tenant_id uuid not null, project_id uuid, lead_id uuid, assigned_to uuid, status text not null default 'bot'::text, visitor_token text, visitor_name text, visitor_phone text, visitor_email text, page_url text, started_at timestamp with time zone not null default now(), assigned_at timestamp with time zone, last_visitor_message_at timestamp with time zone, last_agent_message_at timestamp with time zone, ended_at timestamp with time zone, ended_by uuid, end_reason text, transferred_from uuid, transfer_count integer not null default 0, visitor_token_hash text, source_url text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), parent_conversation_id uuid);
create table if not exists public.chat_faqs (id uuid not null default gen_random_uuid(), tenant_id uuid not null, question text not null, answer text not null, keywords text, sort_order integer not null default 0, is_active boolean not null default true, created_at timestamp with time zone not null default now());
create table if not exists public.chat_rate_events (id bigint generated by default as identity, rate_key text not null, created_at timestamp with time zone not null default now());
create table if not exists public.chat_messages (id uuid not null default gen_random_uuid(), tenant_id uuid, conversation_id uuid not null, sender_type text not null default 'system'::text, sender_id uuid, body text not null default ''::text, created_at timestamp with time zone not null default now());
create table if not exists public.chat_settings (tenant_id uuid not null, enabled boolean not null default false, project_id uuid, public_key text, bot_name text not null default 'Assistant'::text, greeting text not null default 'Hi! How can I help you today?'::text, theme_color text not null default '#2563eb'::text, allowed_domains text[] not null default '{}'::text[], ask_email boolean not null default true, no_agent_message text not null default 'All our agents are busy right now. Please leave your details and we will call you back.'::text, created_at timestamp with time zone not null default now(), updated_at timestamp with time zone not null default now(), reply_timeout_seconds integer not null default 60, max_open_chats integer not null default 3, eligible_roles text[] not null default ARRAY['agent'::text, 'team_leader'::text, 'team_lead'::text, 'supervisor'::text]);
create table if not exists public.company_settings (id boolean not null default true, name text, proprietor text, address text, gstin text, pan text, email text, phone text, website text, updated_by uuid, updated_at timestamp with time zone not null default now());
create table if not exists public.deleted_leads (id uuid not null default gen_random_uuid(), lead_id uuid not null, tenant_id uuid, project_id uuid, lead_name text, phone text, deleted_by uuid, deleted_by_name text, deleted_at timestamp with time zone not null default now(), restored_at timestamp with time zone, lead jsonb not null, call_logs jsonb not null default '[]'::jsonb, follow_ups jsonb not null default '[]'::jsonb);
create table if not exists public.discount_coupons (id uuid not null default gen_random_uuid(), code text not null, description text, discount_percent numeric(5,2) not null, valid_from timestamp with time zone, valid_to timestamp with time zone, is_active boolean not null default true, usage_limit integer, times_used integer not null default 0, created_by uuid, updated_by uuid, created_at timestamp with time zone not null default now(), updated_at timestamp with time zone not null default now());

-- ---------- 3. Keys and checks ----------
do $x$ begin alter table public.chat_agent_presence add constraint chat_agent_presence_pkey PRIMARY KEY (user_id); exception when duplicate_object or duplicate_table or invalid_table_definition then null; end $x$;
do $x$ begin alter table public.chat_conversations add constraint chat_conversations_status_check CHECK ((status = ANY (ARRAY['waiting'::text, 'assigned'::text, 'active'::text, 'ended'::text, 'closed'::text, 'transferred'::text]))); exception when duplicate_object or duplicate_table then null; end $x$;
do $x$ begin alter table public.chat_conversations add constraint chat_conversations_pkey PRIMARY KEY (id); exception when duplicate_object or duplicate_table or invalid_table_definition then null; end $x$;
do $x$ begin alter table public.chat_faqs add constraint chat_faqs_pkey PRIMARY KEY (id); exception when duplicate_object or duplicate_table or invalid_table_definition then null; end $x$;
do $x$ begin alter table public.chat_rate_events add constraint chat_rate_events_pkey PRIMARY KEY (id); exception when duplicate_object or duplicate_table or invalid_table_definition then null; end $x$;
do $x$ begin alter table public.chat_settings add constraint chat_settings_pkey PRIMARY KEY (tenant_id); exception when duplicate_object or duplicate_table or invalid_table_definition then null; end $x$;
do $x$ begin alter table public.chat_settings add constraint chat_settings_public_key_key UNIQUE (public_key); exception when duplicate_object or duplicate_table then null; end $x$;
do $x$ begin alter table public.company_settings add constraint company_settings_pkey PRIMARY KEY (id); exception when duplicate_object or duplicate_table or invalid_table_definition then null; end $x$;
do $x$ begin alter table public.company_settings add constraint company_settings_single_row CHECK (id); exception when duplicate_object or duplicate_table then null; end $x$;
do $x$ begin alter table public.deleted_leads add constraint deleted_leads_pkey PRIMARY KEY (id); exception when duplicate_object or duplicate_table or invalid_table_definition then null; end $x$;
do $x$ begin alter table public.discount_coupons add constraint discount_coupons_dates_check CHECK (((valid_from IS NULL) OR (valid_to IS NULL) OR (valid_to >= valid_from))); exception when duplicate_object or duplicate_table then null; end $x$;
do $x$ begin alter table public.discount_coupons add constraint discount_coupons_pkey PRIMARY KEY (id); exception when duplicate_object or duplicate_table or invalid_table_definition then null; end $x$;
do $x$ begin alter table public.discount_coupons add constraint discount_coupons_percent_check CHECK (((discount_percent > (0)::numeric) AND (discount_percent <= (100)::numeric))); exception when duplicate_object or duplicate_table then null; end $x$;
do $x$ begin alter table public.discount_coupons add constraint discount_coupons_limit_check CHECK (((usage_limit IS NULL) OR (usage_limit > 0))); exception when duplicate_object or duplicate_table then null; end $x$;
do $x$ begin alter table public.discount_coupons add constraint discount_coupons_used_check CHECK ((times_used >= 0)); exception when duplicate_object or duplicate_table then null; end $x$;

-- ---------- 4. Indexes ----------
CREATE UNIQUE INDEX IF NOT EXISTS chat_agent_presence_user_idx ON public.chat_agent_presence USING btree (user_id);
CREATE INDEX IF NOT EXISTS chat_presence_tenant_idx ON public.chat_agent_presence USING btree (tenant_id, is_available);
CREATE INDEX IF NOT EXISTS chat_conversations_parent_idx ON public.chat_conversations USING btree (parent_conversation_id);
CREATE INDEX IF NOT EXISTS chat_conv_tenant_status_idx ON public.chat_conversations USING btree (tenant_id, status, started_at DESC);
CREATE INDEX IF NOT EXISTS chat_conv_agent_idx ON public.chat_conversations USING btree (assigned_to, status);
CREATE INDEX IF NOT EXISTS chat_conv_lead_idx ON public.chat_conversations USING btree (lead_id);
CREATE INDEX IF NOT EXISTS chat_conversations_tenant_created ON public.chat_conversations USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS chat_conversations_lead ON public.chat_conversations USING btree (lead_id);
CREATE INDEX IF NOT EXISTS chat_conversations_assigned_open ON public.chat_conversations USING btree (assigned_to) WHERE (ended_at IS NULL);
CREATE INDEX IF NOT EXISTS chat_conversations_assigned_idx ON public.chat_conversations USING btree (assigned_to, created_at DESC);
CREATE INDEX IF NOT EXISTS chat_faqs_tenant_idx ON public.chat_faqs USING btree (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS chat_rate_events_key_time ON public.chat_rate_events USING btree (rate_key, created_at DESC);
CREATE INDEX IF NOT EXISTS deleted_leads_lead_idx ON public.deleted_leads USING btree (lead_id);
CREATE INDEX IF NOT EXISTS deleted_leads_tenant_idx ON public.deleted_leads USING btree (tenant_id, deleted_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS discount_coupons_code_key ON public.discount_coupons USING btree (upper(code));

-- ---------- 5. Row Level Security ON ----------
alter table public.chat_agent_presence enable row level security;
alter table public.chat_conversations enable row level security;
alter table public.chat_faqs enable row level security;
alter table public.chat_rate_events enable row level security;
alter table public.chat_settings enable row level security;
alter table public.company_settings enable row level security;
alter table public.deleted_leads enable row level security;
alter table public.discount_coupons enable row level security;

-- ---------- 6. RLS policies (who can see which rows) ----------
drop policy if exists chat_presence_read_own_tenant on public.chat_agent_presence; create policy chat_presence_read_own_tenant on public.chat_agent_presence as PERMISSIVE for SELECT to authenticated using ((tenant_id = current_user_tenant_id()));
drop policy if exists chat_conv_read_own_tenant on public.chat_conversations; create policy chat_conv_read_own_tenant on public.chat_conversations as PERMISSIVE for SELECT to authenticated using ((tenant_id = current_user_tenant_id()));
drop policy if exists chat_faqs_read_own_tenant on public.chat_faqs; create policy chat_faqs_read_own_tenant on public.chat_faqs as PERMISSIVE for SELECT to authenticated using ((tenant_id = current_user_tenant_id()));
drop policy if exists chat_settings_read_own_tenant on public.chat_settings; create policy chat_settings_read_own_tenant on public.chat_settings as PERMISSIVE for SELECT to authenticated using ((tenant_id = current_user_tenant_id()));
drop policy if exists "Service role full access on company_settings" on public.company_settings; create policy "Service role full access on company_settings" on public.company_settings as PERMISSIVE for ALL to service_role using (true) with check (true);
drop policy if exists "Service role full access on discount_coupons" on public.discount_coupons; create policy "Service role full access on discount_coupons" on public.discount_coupons as PERMISSIVE for ALL to service_role using (true) with check (true);

-- ---------- 7. Triggers ----------
drop trigger if exists trg_sync_campaign_status_project_ids on public.campaign_statuses; CREATE TRIGGER trg_sync_campaign_status_project_ids BEFORE INSERT OR UPDATE ON public.campaign_statuses FOR EACH ROW EXECUTE FUNCTION public.sync_campaign_status_project_ids();
drop trigger if exists trg_leads_set_phones on public.leads; CREATE TRIGGER trg_leads_set_phones BEFORE INSERT OR UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.leads_set_phones();
drop trigger if exists trg_sync_lead_names on public.leads; CREATE TRIGGER trg_sync_lead_names BEFORE INSERT OR UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.sync_lead_names();

-- ===== 20261224_02_column_fixes =====
-- =============================================================================
-- CallLead: column differences found between OLD and NEW Supabase projects.
-- Run in the NEW project's SQL Editor, after 20261224_01_sync_missing_tables.sql.
-- Safe to run more than once.
-- =============================================================================

-- license_expiry_reminders: old project has 6 columns the new one lacks.
-- The new one has 4 older columns the old project does not use (table is empty
-- in both projects, so dropping them is safe and makes the two identical).
alter table public.license_expiry_reminders
  add column if not exists error_message     text,
  add column if not exists is_override       boolean default false,
  add column if not exists skip_reason       text,
  add column if not exists triggered_by      uuid,
  add column if not exists triggered_by_name text,
  add column if not exists triggered_by_role text;

alter table public.license_expiry_reminders
  drop column if exists copy_sent_to,
  drop column if exists error,
  drop column if exists sent_by,
  drop column if exists sent_by_name;

-- license_periods
alter table public.license_periods
  add column if not exists approved_by         uuid,
  add column if not exists approved_by_display text,
  add column if not exists transaction_id      uuid;

-- projects (soft delete)
alter table public.projects
  add column if not exists deleted_at timestamp with time zone,
  add column if not exists deleted_by uuid;

-- transactions (coupon / discount details; date column type must be "date")
alter table public.transactions
  add column if not exists coupon_code      text,
  add column if not exists coupon_id        uuid,
  add column if not exists discount_amount  integer,
  add column if not exists discount_percent numeric,
  add column if not exists original_amount  integer;

do $x$
begin
  if (select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'transactions' and column_name = 'transaction_date') <> 'date' then
    alter table public.transactions
      alter column transaction_date type date using transaction_date::date;
  end if;
end $x$;

-- ===== 20261224_03_constraints_and_indexes =====
-- =============================================================================
-- CallLead: constraints, indexes and security rules that exist in the OLD Supabase
-- project but were missing in the NEW one (14 tables).
-- Run in the NEW project's SQL Editor, after 20261224_01 and 20261224_02.
-- Safe to run more than once: every item is skipped if it already exists.
-- (Identical duplicate indexes from the old project are copied only once.)
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;


-- ---------- 1. Keys, unique rules and checks ----------
-- call_logs
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_android_call_uniq' or pg_get_constraintdef(oid) = 'UNIQUE (tenant_id, agent_id, android_call_id)')) then alter table public.call_logs add constraint call_logs_android_call_uniq UNIQUE (tenant_id, agent_id, android_call_id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_call_direction_chk' or pg_get_constraintdef(oid) = 'CHECK (((call_direction IS NULL) OR (call_direction = ANY (ARRAY[''incoming''::text, ''outgoing''::text, ''missed''::text, ''outbound''::text]))))')) then alter table public.call_logs add constraint call_logs_call_direction_chk CHECK (((call_direction IS NULL) OR (call_direction = ANY (ARRAY['incoming'::text, 'outgoing'::text, 'missed'::text, 'outbound'::text])))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_call_outcome_chk' or pg_get_constraintdef(oid) = 'CHECK (((call_outcome IS NULL) OR (call_outcome = ANY (ARRAY[''outgoing_connected''::text, ''outgoing_not_connected''::text, ''incoming_connected''::text, ''incoming_missed''::text])))) NOT VALID')) then alter table public.call_logs add constraint call_logs_call_outcome_chk CHECK (((call_outcome IS NULL) OR (call_outcome = ANY (ARRAY['outgoing_connected'::text, 'outgoing_not_connected'::text, 'incoming_connected'::text, 'incoming_missed'::text])))) NOT VALID; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_call_state_check' or pg_get_constraintdef(oid) = 'CHECK ((call_state = ANY (ARRAY[''initiated''::text, ''ringing''::text, ''connected''::text, ''on_hold''::text, ''transferred''::text, ''ended''::text, ''failed''::text])))')) then alter table public.call_logs add constraint call_logs_call_state_check CHECK ((call_state = ANY (ARRAY['initiated'::text, 'ringing'::text, 'connected'::text, 'on_hold'::text, 'transferred'::text, 'ended'::text, 'failed'::text]))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_call_status_chk' or pg_get_constraintdef(oid) = 'CHECK (((call_status IS NULL) OR (call_status = ANY (ARRAY[''connected''::text, ''not_connected''::text, ''dropped''::text]))))')) then alter table public.call_logs add constraint call_logs_call_status_chk CHECK (((call_status IS NULL) OR (call_status = ANY (ARRAY['connected'::text, 'not_connected'::text, 'dropped'::text])))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_direction_chk' or pg_get_constraintdef(oid) = 'CHECK ((direction = ANY (ARRAY[''inbound''::text, ''outbound''::text]))) NOT VALID')) then alter table public.call_logs add constraint call_logs_direction_chk CHECK ((direction = ANY (ARRAY['inbound'::text, 'outbound'::text]))) NOT VALID; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_outcome_chk' or pg_get_constraintdef(oid) = 'CHECK ((call_outcome = ANY (ARRAY[''outgoing_connected''::text, ''outgoing_not_connected''::text, ''incoming_connected''::text, ''incoming_missed''::text]))) NOT VALID')) then alter table public.call_logs add constraint call_logs_outcome_chk CHECK ((call_outcome = ANY (ARRAY['outgoing_connected'::text, 'outgoing_not_connected'::text, 'incoming_connected'::text, 'incoming_missed'::text]))) NOT VALID; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.call_logs add constraint call_logs_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_source_chk' or pg_get_constraintdef(oid) = 'CHECK (((source IS NULL) OR (source = ANY (ARRAY[''web''::text, ''android_app''::text])))) NOT VALID')) then alter table public.call_logs add constraint call_logs_source_chk CHECK (((source IS NULL) OR (source = ANY (ARRAY['web'::text, 'android_app'::text])))) NOT VALID; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- chat_messages
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.chat_messages'::regclass and (conname = 'chat_messages_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.chat_messages add constraint chat_messages_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.chat_messages'::regclass and (conname = 'chat_messages_sender_type_check' or pg_get_constraintdef(oid) = 'CHECK ((sender_type = ANY (ARRAY[''visitor''::text, ''agent''::text, ''system''::text, ''bot''::text]))) NOT VALID')) then alter table public.chat_messages add constraint chat_messages_sender_type_check CHECK ((sender_type = ANY (ARRAY['visitor'::text, 'agent'::text, 'system'::text, 'bot'::text]))) NOT VALID; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- device_calls
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.device_calls'::regclass and (conname = 'device_calls_agent_id_device_call_id_key' or pg_get_constraintdef(oid) = 'UNIQUE (agent_id, device_call_id)')) then alter table public.device_calls add constraint device_calls_agent_id_device_call_id_key UNIQUE (agent_id, device_call_id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.device_calls'::regclass and (conname = 'device_calls_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.device_calls add constraint device_calls_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.device_calls'::regclass and (conname = 'device_calls_recording_status_chk' or pg_get_constraintdef(oid) = 'CHECK (((recording_status IS NULL) OR (recording_status = ANY (ARRAY[''none''::text, ''pending''::text, ''uploaded''::text, ''failed''::text, ''not_found''::text, ''blocked_quota''::text])))) NOT VALID')) then alter table public.device_calls add constraint device_calls_recording_status_chk CHECK (((recording_status IS NULL) OR (recording_status = ANY (ARRAY['none'::text, 'pending'::text, 'uploaded'::text, 'failed'::text, 'not_found'::text, 'blocked_quota'::text])))) NOT VALID; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- dispositions
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.dispositions'::regclass and (conname = 'dispositions_call_result_check' or pg_get_constraintdef(oid) = 'CHECK (((call_result IS NULL) OR (call_result = ANY (ARRAY[''connected''::text, ''not_connected''::text]))))')) then alter table public.dispositions add constraint dispositions_call_result_check CHECK (((call_result IS NULL) OR (call_result = ANY (ARRAY['connected'::text, 'not_connected'::text])))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.dispositions'::regclass and (conname = 'dispositions_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.dispositions add constraint dispositions_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.dispositions'::regclass and (conname = 'dispositions_project_id_name_key' or pg_get_constraintdef(oid) = 'UNIQUE (project_id, name)')) then alter table public.dispositions add constraint dispositions_project_id_name_key UNIQUE (project_id, name); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- incoming_call_events
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.incoming_call_events'::regclass and (conname = 'incoming_call_events_android_uniq' or pg_get_constraintdef(oid) = 'UNIQUE (user_id, android_call_id)')) then alter table public.incoming_call_events add constraint incoming_call_events_android_uniq UNIQUE (user_id, android_call_id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.incoming_call_events'::regclass and (conname = 'incoming_call_events_direction_chk' or pg_get_constraintdef(oid) = 'CHECK ((direction = ANY (ARRAY[''inbound''::text, ''outbound''::text]))) NOT VALID')) then alter table public.incoming_call_events add constraint incoming_call_events_direction_chk CHECK ((direction = ANY (ARRAY['inbound'::text, 'outbound'::text]))) NOT VALID; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.incoming_call_events'::regclass and (conname = 'incoming_call_events_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.incoming_call_events add constraint incoming_call_events_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.incoming_call_events'::regclass and (conname = 'incoming_call_events_state_chk' or pg_get_constraintdef(oid) = 'CHECK ((event_state = ANY (ARRAY[''ringing''::text, ''answered''::text, ''ended''::text, ''missed''::text, ''dismissed''::text]))) NOT VALID')) then alter table public.incoming_call_events add constraint incoming_call_events_state_chk CHECK ((event_state = ANY (ARRAY['ringing'::text, 'answered'::text, 'ended'::text, 'missed'::text, 'dismissed'::text]))) NOT VALID; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- leads
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and (conname = 'leads_call_status_check' or pg_get_constraintdef(oid) = 'CHECK ((call_status = ANY (ARRAY[''pending''::text, ''called''::text, ''follow_up''::text, ''completed''::text, ''cancelled''::text])))')) then alter table public.leads add constraint leads_call_status_check CHECK ((call_status = ANY (ARRAY['pending'::text, 'called'::text, 'follow_up'::text, 'completed'::text, 'cancelled'::text]))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and (conname = 'leads_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.leads add constraint leads_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- license_expiry_reminders
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.license_expiry_reminders'::regclass and (conname = 'license_expiry_reminders_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.license_expiry_reminders add constraint license_expiry_reminders_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.license_expiry_reminders'::regclass and (conname = 'license_expiry_reminders_status_check' or pg_get_constraintdef(oid) = 'CHECK ((status = ANY (ARRAY[''sent''::text, ''failed''::text, ''skipped''::text])))')) then alter table public.license_expiry_reminders add constraint license_expiry_reminders_status_check CHECK ((status = ANY (ARRAY['sent'::text, 'failed'::text, 'skipped'::text]))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- license_periods
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.license_periods'::regclass and (conname = 'license_periods_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.license_periods add constraint license_periods_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.license_periods'::regclass and (conname = 'license_periods_seat_count_check' or pg_get_constraintdef(oid) = 'CHECK ((seat_count >= 0))')) then alter table public.license_periods add constraint license_periods_seat_count_check CHECK ((seat_count >= 0)); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- mobile_devices
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.mobile_devices'::regclass and (conname = 'mobile_devices_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.mobile_devices add constraint mobile_devices_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.mobile_devices'::regclass and (conname = 'mobile_devices_token_hash_key' or pg_get_constraintdef(oid) = 'UNIQUE (token_hash)')) then alter table public.mobile_devices add constraint mobile_devices_token_hash_key UNIQUE (token_hash); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- profiles
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and (conname = 'profiles_email_key' or pg_get_constraintdef(oid) = 'UNIQUE (email)')) then alter table public.profiles add constraint profiles_email_key UNIQUE (email); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and (conname = 'profiles_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and (conname = 'profiles_role_check' or pg_get_constraintdef(oid) = 'CHECK ((role = ANY (ARRAY[''super_admin''::text, ''platform_ops''::text, ''tenant_admin''::text, ''admin''::text, ''manager''::text, ''supervisor''::text, ''team_leader''::text, ''team_lead''::text, ''agent''::text, ''billing''::text, ''billing_admin''::text, ''support''::text, ''noc''::text, ''knock''::text, ''provisioning''::text]))) NOT VALID')) then alter table public.profiles add constraint profiles_role_check CHECK ((role = ANY (ARRAY['super_admin'::text, 'platform_ops'::text, 'tenant_admin'::text, 'admin'::text, 'manager'::text, 'supervisor'::text, 'team_leader'::text, 'team_lead'::text, 'agent'::text, 'billing'::text, 'billing_admin'::text, 'support'::text, 'noc'::text, 'knock'::text, 'provisioning'::text]))) NOT VALID; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and (conname = 'profiles_telephony_type_check' or pg_get_constraintdef(oid) = 'CHECK ((telephony_type = ANY (ARRAY[''mobile''::text, ''simple2call''::text])))')) then alter table public.profiles add constraint profiles_telephony_type_check CHECK ((telephony_type = ANY (ARRAY['mobile'::text, 'simple2call'::text]))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and (conname = 'profiles_user_id_length_check' or pg_get_constraintdef(oid) = 'CHECK (((user_id IS NOT NULL) AND ((char_length(TRIM(BOTH FROM user_id)) >= 1) AND (char_length(TRIM(BOTH FROM user_id)) <= 20))))')) then alter table public.profiles add constraint profiles_user_id_length_check CHECK (((user_id IS NOT NULL) AND ((char_length(TRIM(BOTH FROM user_id)) >= 1) AND (char_length(TRIM(BOTH FROM user_id)) <= 20)))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- project_fields
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.project_fields'::regclass and (conname = 'project_fields_field_type_check' or pg_get_constraintdef(oid) = 'CHECK ((field_type = ANY (ARRAY[''text''::text, ''dropdown''::text, ''number''::text])))')) then alter table public.project_fields add constraint project_fields_field_type_check CHECK ((field_type = ANY (ARRAY['text'::text, 'dropdown'::text, 'number'::text]))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.project_fields'::regclass and (conname = 'project_fields_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.project_fields add constraint project_fields_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.project_fields'::regclass and (conname = 'project_fields_project_id_scope_field_key_key' or pg_get_constraintdef(oid) = 'UNIQUE (project_id, scope, field_key)')) then alter table public.project_fields add constraint project_fields_project_id_scope_field_key_key UNIQUE (project_id, scope, field_key); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.project_fields'::regclass and (conname = 'project_fields_scope_check' or pg_get_constraintdef(oid) = 'CHECK ((scope = ANY (ARRAY[''lead''::text, ''call''::text])))')) then alter table public.project_fields add constraint project_fields_scope_check CHECK ((scope = ANY (ARRAY['lead'::text, 'call'::text]))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- tenant_kyc
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.tenant_kyc'::regclass and (conname = 'tenant_kyc_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.tenant_kyc add constraint tenant_kyc_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.tenant_kyc'::regclass and (conname = 'tenant_kyc_tenant_id_key' or pg_get_constraintdef(oid) = 'UNIQUE (tenant_id)')) then alter table public.tenant_kyc add constraint tenant_kyc_tenant_id_key UNIQUE (tenant_id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- tenants
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.tenants'::regclass and (conname = 'tenants_max_licenses_check' or pg_get_constraintdef(oid) = 'CHECK ((max_licenses >= 0))')) then alter table public.tenants add constraint tenants_max_licenses_check CHECK ((max_licenses >= 0)); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.tenants'::regclass and (conname = 'tenants_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.tenants add constraint tenants_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.tenants'::regclass and (conname = 'tenants_status_check' or pg_get_constraintdef(oid) = 'CHECK ((status = ANY (ARRAY[''active''::text, ''disabled''::text, ''suspended''::text, ''inactive''::text])))')) then alter table public.tenants add constraint tenants_status_check CHECK ((status = ANY (ARRAY['active'::text, 'disabled'::text, 'suspended'::text, 'inactive'::text]))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.tenants'::regclass and (conname = 'tenants_tenant_code_key' or pg_get_constraintdef(oid) = 'UNIQUE (tenant_code)')) then alter table public.tenants add constraint tenants_tenant_code_key UNIQUE (tenant_code); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- transactions
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.transactions'::regclass and (conname = 'transactions_amount_check' or pg_get_constraintdef(oid) = 'CHECK ((amount >= 0))')) then alter table public.transactions add constraint transactions_amount_check CHECK ((amount >= 0)); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.transactions'::regclass and (conname = 'transactions_duration_days_check' or pg_get_constraintdef(oid) = 'CHECK ((duration_days > 0))')) then alter table public.transactions add constraint transactions_duration_days_check CHECK ((duration_days > 0)); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.transactions'::regclass and (conname = 'transactions_gateway_order_id_key' or pg_get_constraintdef(oid) = 'UNIQUE (gateway_order_id)')) then alter table public.transactions add constraint transactions_gateway_order_id_key UNIQUE (gateway_order_id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.transactions'::regclass and (conname = 'transactions_gateway_payment_id_key' or pg_get_constraintdef(oid) = 'UNIQUE (gateway_payment_id)')) then alter table public.transactions add constraint transactions_gateway_payment_id_key UNIQUE (gateway_payment_id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.transactions'::regclass and (conname = 'transactions_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.transactions add constraint transactions_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.transactions'::regclass and (conname = 'transactions_seats_added_check' or pg_get_constraintdef(oid) = 'CHECK ((seats_added > 0))')) then alter table public.transactions add constraint transactions_seats_added_check CHECK ((seats_added > 0)); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- user_sessions
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.user_sessions'::regclass and (conname = 'user_sessions_device_type_check' or pg_get_constraintdef(oid) = 'CHECK ((device_type = ANY (ARRAY[''web''::text, ''mobile''::text])))')) then alter table public.user_sessions add constraint user_sessions_device_type_check CHECK ((device_type = ANY (ARRAY['web'::text, 'mobile'::text]))); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.user_sessions'::regclass and (conname = 'user_sessions_pkey' or pg_get_constraintdef(oid) = 'PRIMARY KEY (id)')) then alter table public.user_sessions add constraint user_sessions_pkey PRIMARY KEY (id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.user_sessions'::regclass and (conname = 'user_sessions_token_hash_key' or pg_get_constraintdef(oid) = 'UNIQUE (token_hash)')) then alter table public.user_sessions add constraint user_sessions_token_hash_key UNIQUE (token_hash); end if; exception when duplicate_table or duplicate_object then null; end $x$;

-- ---------- 2. Foreign keys (links between tables) ----------
-- call_logs
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_agent_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (agent_id) REFERENCES profiles(id)')) then alter table public.call_logs add constraint call_logs_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES profiles(id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_disposition_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (disposition_id) REFERENCES dispositions(id)')) then alter table public.call_logs add constraint call_logs_disposition_id_fkey FOREIGN KEY (disposition_id) REFERENCES dispositions(id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_lead_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE')) then alter table public.call_logs add constraint call_logs_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_project_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE')) then alter table public.call_logs add constraint call_logs_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.call_logs'::regclass and (conname = 'call_logs_tenant_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE')) then alter table public.call_logs add constraint call_logs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- chat_messages
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.chat_messages'::regclass and (conname = 'chat_messages_conversation_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE')) then alter table public.chat_messages add constraint chat_messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- dispositions
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.dispositions'::regclass and (conname = 'dispositions_project_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE')) then alter table public.dispositions add constraint dispositions_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.dispositions'::regclass and (conname = 'dispositions_tenant_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE')) then alter table public.dispositions add constraint dispositions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- leads
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and (conname = 'leads_assigned_to_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (assigned_to) REFERENCES profiles(id)')) then alter table public.leads add constraint leads_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES profiles(id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and (conname = 'leads_created_by_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL')) then alter table public.leads add constraint leads_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and (conname = 'leads_project_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE')) then alter table public.leads add constraint leads_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.leads'::regclass and (conname = 'leads_tenant_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE')) then alter table public.leads add constraint leads_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- license_expiry_reminders
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.license_expiry_reminders'::regclass and (conname = 'license_expiry_reminders_period_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (license_period_id) REFERENCES license_periods(id) ON DELETE SET NULL')) then alter table public.license_expiry_reminders add constraint license_expiry_reminders_period_fkey FOREIGN KEY (license_period_id) REFERENCES license_periods(id) ON DELETE SET NULL; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.license_expiry_reminders'::regclass and (conname = 'license_expiry_reminders_tenant_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE')) then alter table public.license_expiry_reminders add constraint license_expiry_reminders_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- license_periods
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.license_periods'::regclass and (conname = 'license_periods_changed_by_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (changed_by) REFERENCES profiles(id)')) then alter table public.license_periods add constraint license_periods_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES profiles(id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.license_periods'::regclass and (conname = 'license_periods_tenant_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE')) then alter table public.license_periods add constraint license_periods_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.license_periods'::regclass and (conname = 'license_periods_transaction_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE SET NULL')) then alter table public.license_periods add constraint license_periods_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE SET NULL; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- profiles
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and (conname = 'profiles_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE')) then alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and (conname = 'profiles_reports_to_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (reports_to) REFERENCES profiles(id) ON DELETE SET NULL')) then alter table public.profiles add constraint profiles_reports_to_fkey FOREIGN KEY (reports_to) REFERENCES profiles(id) ON DELETE SET NULL; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and (conname = 'profiles_tenant_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE')) then alter table public.profiles add constraint profiles_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- project_fields
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.project_fields'::regclass and (conname = 'project_fields_project_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE')) then alter table public.project_fields add constraint project_fields_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.project_fields'::regclass and (conname = 'project_fields_tenant_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE')) then alter table public.project_fields add constraint project_fields_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- tenant_kyc
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.tenant_kyc'::regclass and (conname = 'tenant_kyc_tenant_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE')) then alter table public.tenant_kyc add constraint tenant_kyc_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- tenants
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.tenants'::regclass and (conname = 'tenants_updated_by_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (updated_by) REFERENCES profiles(id)')) then alter table public.tenants add constraint tenants_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES profiles(id); end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- transactions
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.transactions'::regclass and (conname = 'transactions_coupon_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (coupon_id) REFERENCES discount_coupons(id) ON DELETE SET NULL')) then alter table public.transactions add constraint transactions_coupon_id_fkey FOREIGN KEY (coupon_id) REFERENCES discount_coupons(id) ON DELETE SET NULL; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.transactions'::regclass and (conname = 'transactions_created_by_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL')) then alter table public.transactions add constraint transactions_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL; end if; exception when duplicate_table or duplicate_object then null; end $x$;
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.transactions'::regclass and (conname = 'transactions_tenant_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE')) then alter table public.transactions add constraint transactions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;
-- user_sessions
do $x$ begin if not exists (select 1 from pg_constraint where conrelid = 'public.user_sessions'::regclass and (conname = 'user_sessions_user_id_fkey' or pg_get_constraintdef(oid) = 'FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE')) then alter table public.user_sessions add constraint user_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE; end if; exception when duplicate_table or duplicate_object then null; end $x$;

-- ---------- 3. Indexes ----------
-- call_logs
CREATE UNIQUE INDEX IF NOT EXISTS call_logs_android_uniq ON public.call_logs USING btree (agent_id, android_call_id);
CREATE INDEX IF NOT EXISTS call_logs_lead_recent ON public.call_logs USING btree (lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS call_logs_tenant_agent_created_idx ON public.call_logs USING btree (tenant_id, agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS call_logs_tenant_status_idx ON public.call_logs USING btree (tenant_id, call_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_agent_created ON public.call_logs USING btree (agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_external_id ON public.call_logs USING btree (external_call_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_project ON public.call_logs USING btree (project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_tenant_created ON public.call_logs USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_tenant_project_created ON public.call_logs USING btree (tenant_id, project_id, created_at DESC);
-- chat_messages
CREATE INDEX IF NOT EXISTS chat_messages_conv_created ON public.chat_messages USING btree (conversation_id, created_at);
-- device_calls
CREATE INDEX IF NOT EXISTS device_calls_call_log_idx ON public.device_calls USING btree (call_log_id);
CREATE INDEX IF NOT EXISTS device_calls_lead_idx ON public.device_calls USING btree (lead_id);
CREATE INDEX IF NOT EXISTS device_calls_tenant_agent_started_idx ON public.device_calls USING btree (tenant_id, agent_id, started_at DESC);
CREATE INDEX IF NOT EXISTS device_calls_tenant_idx ON public.device_calls USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS device_calls_tenant_status_idx ON public.device_calls USING btree (tenant_id, recording_status);
CREATE INDEX IF NOT EXISTS device_calls_unlinked_idx ON public.device_calls USING btree (tenant_id, created_at DESC) WHERE (call_log_id IS NULL);
-- dispositions
CREATE INDEX IF NOT EXISTS idx_dispositions_campaign_id ON public.dispositions USING btree (campaign_id);
-- incoming_call_events
CREATE INDEX IF NOT EXISTS incoming_call_events_user_idx ON public.incoming_call_events USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS incoming_call_events_user_state_idx ON public.incoming_call_events USING btree (user_id, event_state, created_at DESC);
-- leads
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON public.leads USING btree (assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_campaign_id ON public.leads USING btree (campaign_id);
CREATE INDEX IF NOT EXISTS idx_leads_campaign_phone ON public.leads USING btree (project_id, phone);
CREATE INDEX IF NOT EXISTS idx_leads_created_by ON public.leads USING btree (created_by);
CREATE INDEX IF NOT EXISTS idx_leads_project_assigned ON public.leads USING btree (project_id, assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_project_created ON public.leads USING btree (project_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS idx_leads_project_disposition ON public.leads USING btree (project_id, disposition);
CREATE INDEX IF NOT EXISTS idx_leads_project_status ON public.leads USING btree (project_id, call_status);
CREATE INDEX IF NOT EXISTS idx_leads_project_unassigned ON public.leads USING btree (project_id) WHERE (assigned_to IS NULL);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_assigned ON public.leads USING btree (tenant_id, assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_created ON public.leads USING btree (tenant_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_followup ON public.leads USING btree (tenant_id, follow_up_at) WHERE (follow_up_at IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_phone ON public.leads USING btree (tenant_id, phone);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_project ON public.leads USING btree (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_project_status ON public.leads USING btree (tenant_id, project_id, status);
CREATE INDEX IF NOT EXISTS leads_email_trgm ON public.leads USING gin (email gin_trgm_ops);
CREATE INDEX IF NOT EXISTS leads_full_name_trgm ON public.leads USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS leads_lead_origin_idx ON public.leads USING btree (tenant_id, lead_origin);
CREATE INDEX IF NOT EXISTS leads_name_trgm ON public.leads USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS leads_phone_trgm ON public.leads USING gin (phone gin_trgm_ops);
CREATE INDEX IF NOT EXISTS leads_phones_gin ON public.leads USING gin (phones_normalized);
CREATE INDEX IF NOT EXISTS leads_tenant_phone_norm ON public.leads USING btree (tenant_id, phone_normalized);
-- license_expiry_reminders
CREATE INDEX IF NOT EXISTS idx_license_expiry_reminders_period ON public.license_expiry_reminders USING btree (license_period_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_license_expiry_reminders_tenant ON public.license_expiry_reminders USING btree (tenant_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS license_expiry_reminders_sent_once ON public.license_expiry_reminders USING btree (license_period_id, expires_at) WHERE ((status = 'sent'::text) AND (NOT is_override));
-- license_periods
CREATE INDEX IF NOT EXISTS idx_license_periods_tenant_ends ON public.license_periods USING btree (tenant_id, ends_at DESC);
CREATE INDEX IF NOT EXISTS idx_license_periods_tenant_window ON public.license_periods USING btree (tenant_id, starts_at, ends_at);
-- mobile_devices
CREATE INDEX IF NOT EXISTS mobile_devices_install_idx ON public.mobile_devices USING btree (install_id) WHERE (revoked_at IS NULL);
CREATE INDEX IF NOT EXISTS mobile_devices_user_active_idx ON public.mobile_devices USING btree (user_id) WHERE (revoked_at IS NULL);
-- profiles
CREATE INDEX IF NOT EXISTS idx_profiles_reports_to ON public.profiles USING btree (reports_to);
CREATE INDEX IF NOT EXISTS idx_profiles_tenant ON public.profiles USING btree (tenant_id);
CREATE INDEX IF NOT EXISTS idx_profiles_tenant_reports_to ON public.profiles USING btree (tenant_id, reports_to);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_user_id_unique_idx ON public.profiles USING btree (lower(TRIM(BOTH FROM user_id)));
-- transactions
CREATE INDEX IF NOT EXISTS idx_transactions_coupon ON public.transactions USING btree (coupon_id) WHERE (coupon_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_transactions_status_created ON public.transactions USING btree (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_tenant_created ON public.transactions USING btree (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_tenant_status_created ON public.transactions USING btree (tenant_id, status, created_at DESC);
-- user_sessions
CREATE INDEX IF NOT EXISTS user_sessions_active ON public.user_sessions USING btree (user_id) WHERE (revoked_at IS NULL);
CREATE UNIQUE INDEX IF NOT EXISTS user_sessions_one_per_type ON public.user_sessions USING btree (user_id, device_type) WHERE ((revoked_at IS NULL) AND enforce_single);

-- ---------- 4. Security rules (RLS policies) ----------
-- chat_messages
drop policy if exists chat_msg_read_own_tenant on public.chat_messages; create policy chat_msg_read_own_tenant on public.chat_messages as PERMISSIVE for SELECT to authenticated using ((tenant_id = current_user_tenant_id()));
-- license_expiry_reminders
drop policy if exists "Service role full access on license_expiry_reminders" on public.license_expiry_reminders; create policy "Service role full access on license_expiry_reminders" on public.license_expiry_reminders as PERMISSIVE for ALL to service_role using (true) with check (true);
drop policy if exists super_admin_all_license_expiry_reminders on public.license_expiry_reminders; create policy super_admin_all_license_expiry_reminders on public.license_expiry_reminders as PERMISSIVE for ALL to public using ((current_user_role() = 'super_admin'::text)) with check ((current_user_role() = 'super_admin'::text));

-- ===== 20261224_04_performance_indexes =====
-- =============================================================================
-- CallLead: extra indexes for lead-management workloads (speed for production).
-- Run in the NEW project's SQL Editor AFTER 20261224_03_constraints_and_indexes.sql.
-- Safe to run more than once: every index is skipped if the table/column is missing
-- or if an existing index already starts with the same columns.
-- =============================================================================

-- Needed for fast "contains" search (name / phone / email) on leads.
create extension if not exists pg_trgm with schema extensions;

-- ---------- A. Hand-picked indexes (based on how the app queries) ----------
do $x$
declare
  spec text; p text[]; v_tbl text; v_name text; v_cols text; v_where text;
  v_first text[]; v_have text[]; v_n int; v_exists boolean; v_reg regclass; r record;
begin
  foreach spec in array array[
    -- leads: campaign lead list (newest first), agent's leads by status, dashboard status counts
    'leads|idx_leads_tenant_project_created|tenant_id, project_id, created_at desc|',
    'leads|idx_leads_tenant_assigned_status|tenant_id, assigned_to, status|',
    'leads|idx_leads_tenant_status|tenant_id, status|',
    -- call_logs: reports by call start time
    'call_logs|idx_call_logs_tenant_started|tenant_id, started_at desc|',
    -- follow_ups: "due follow-ups" lists
    'follow_ups|idx_follow_ups_tenant_status_scheduled|tenant_id, status, scheduled_at|',
    -- profiles / team lookups
    'profiles|idx_profiles_tenant_role|tenant_id, role|',
    'campaign_members|idx_campaign_members_campaign_user|campaign_id, user_id|',
    -- sessions
    'user_session_logs|idx_session_logs_tenant_active|tenant_id, last_seen_at desc|status = ''active''',
    -- clean-up jobs that delete old rows by date
    'incoming_call_events|idx_incoming_call_events_created|created_at|',
    'device_actions|idx_device_actions_created|created_at|',
    'device_actions|idx_device_actions_expires_open|expires_at|status in (''pending'',''delivered'')',
    'chat_rate_events|idx_chat_rate_events_created|created_at|',
    -- chat
    'chat_messages|idx_chat_messages_conversation_created|conversation_id, created_at|',
    -- payments and licences
    'transactions|idx_transactions_tenant_created|tenant_id, created_at desc|',
    'transactions|idx_transactions_coupon|coupon_id|coupon_id is not null',
    'license_periods|idx_license_periods_ends_at|ends_at|',
    'license_periods|idx_license_periods_transaction|transaction_id|transaction_id is not null',
    -- lead activity timeline for WhatsApp / SMS / email sends
    'channel_send_logs|idx_channel_send_logs_lead_created|lead_id, created_at desc|'
  ] loop
    p := string_to_array(spec, '|');
    v_tbl := p[1]; v_name := p[2]; v_cols := p[3]; v_where := coalesce(p[4], '');

    v_reg := to_regclass('public.' || v_tbl);
    if v_reg is null then raise notice 'skip % (table missing)', v_name; continue; end if;

    select array_agg(split_part(trim(c), ' ', 1) order by o) into v_first
      from unnest(string_to_array(v_cols, ',')) with ordinality as t(c, o);
    select count(*) into v_n from pg_attribute a
      where a.attrelid = v_reg and a.attname::text = any (v_first) and a.attnum > 0 and not a.attisdropped;
    if v_n <> array_length(v_first, 1) then raise notice 'skip % (column missing)', v_name; continue; end if;

    v_exists := false;
    if v_where = '' then
      for r in select i.indrelid, i.indkey::text as k from pg_index i
               where i.indrelid = v_reg and i.indpred is null and i.indexprs is null loop
        select array_agg(a.attname::text order by u.ord) into v_have
          from unnest(string_to_array(r.k, ' ')::int2[]) with ordinality as u(attnum, ord)
          join pg_attribute a on a.attrelid = r.indrelid and a.attnum = u.attnum;
        if v_have[1:array_length(v_first, 1)] = v_first then v_exists := true; exit; end if;
      end loop;
    end if;
    if v_exists then raise notice 'skip % (already covered)', v_name; continue; end if;

    execute format('create index if not exists %I on public.%I (%s)%s',
      v_name, v_tbl, v_cols, case when v_where <> '' then ' where ' || v_where else '' end);
    raise notice 'created %', v_name;
  end loop;
end $x$;

-- ---------- B. Search on leads (the app searches name, phone and email with "contains") ----------
create index if not exists leads_name_trgm          on public.leads using gin (name          gin_trgm_ops);
create index if not exists leads_full_name_trgm     on public.leads using gin (full_name     gin_trgm_ops);
create index if not exists leads_customer_name_trgm on public.leads using gin (customer_name gin_trgm_ops);
create index if not exists leads_phone_trgm         on public.leads using gin (phone         gin_trgm_ops);
create index if not exists leads_email_trgm         on public.leads using gin (email         gin_trgm_ops);

-- ---------- C. Every foreign key gets an index (makes deletes and joins fast) ----------
-- Without this, deleting a lead or a tenant scans the whole follow_ups / call_logs table.
do $x$
declare r record;
begin
  for r in
    select c.relname::text as tbl, k.conname,
           (select string_agg(quote_ident(a.attname), ', ' order by u.ord)
              from unnest(k.conkey) with ordinality as u(attnum, ord)
              join pg_attribute a on a.attrelid = k.conrelid and a.attnum = u.attnum) as cols
    from pg_constraint k
    join pg_class c on c.oid = k.conrelid
    where k.contype = 'f'
      and k.connamespace = (select oid from pg_namespace where nspname = 'public')
      and not exists (
        select 1 from pg_index i
        where i.indrelid = k.conrelid and i.indpred is null and i.indexprs is null
          and (string_to_array(i.indkey::text, ' '))[1:array_length(k.conkey, 1)]
              = (select array_agg(u.attnum::text order by u.ord)
                   from unnest(k.conkey) with ordinality as u(attnum, ord)))
  loop
    execute format('create index if not exists %I on public.%I (%s)',
      left('idx_' || r.tbl || '_' || regexp_replace(r.cols, '[^a-z0-9_]+', '_', 'g') || '_fk', 63), r.tbl, r.cols);
    raise notice 'created foreign-key index on %.(%)', r.tbl, r.cols;
  end loop;
end $x$;

-- ---------- D. Refresh statistics so the database uses the new indexes ----------
analyze;

analyze;

-- ===== 20261226_01_accounts_consent =====
-- Logo options, login lock / inactivity / forced password change, consent records, billing details.
-- Safe to run more than once.
alter table public.company_settings add column if not exists logo_places jsonb;
alter table public.company_settings add column if not exists billing_email text;
alter table public.company_settings add column if not exists sales_email text;
alter table public.company_settings add column if not exists admin_alert_email text;

-- Server-only (RLS on, no policies): users cannot clear their own lock from the browser.
create table if not exists public.user_security (
  user_id uuid primary key references auth.users(id) on delete cascade,
  failed_attempts integer not null default 0,
  locked_at timestamptz,
  last_seen_at timestamptz,
  must_change_password boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.user_security enable row level security;

create table if not exists public.consent_records (
  id bigint generated by default as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  email text,
  policy_version text not null,
  source text not null,
  created_at timestamptz not null default now()
);
alter table public.consent_records add column if not exists tenant_id uuid;
alter table public.consent_records add column if not exists phone text;
alter table public.consent_records enable row level security;
create index if not exists consent_records_user on public.consent_records (user_id);

-- The inactivity clock starts today for existing users, so nobody is shut out on day one.
insert into public.user_security (user_id, last_seen_at)
select p.id, now() from public.profiles p join auth.users u on u.id = p.id
on conflict (user_id) do nothing;

create or replace function public.record_failed_login(p_user uuid) returns integer
language sql security definer set search_path = public as $$
  insert into user_security (user_id, failed_attempts) values (p_user, 1)
  on conflict (user_id) do update set failed_attempts = user_security.failed_attempts + 1, updated_at = now()
  returning failed_attempts;
$$;
revoke all on function public.record_failed_login(uuid) from public, anon, authenticated;
grant execute on function public.record_failed_login(uuid) to service_role;

alter table public.tenants add column if not exists inactive_after_days integer not null default 30;
alter table public.tenants add column if not exists billing_city text;
alter table public.tenants add column if not exists billing_pincode text;
alter table public.tenants add column if not exists billing_contact_name text;
alter table public.tenants add column if not exists cin_udyam text;
alter table public.tenants add column if not exists signatory_name text;

-- Existing customers: take billing email / mobile from their first tenant admin where empty.
update public.tenants t set
  billing_email = coalesce(nullif(t.billing_email, ''), a.email),
  billing_phone = coalesce(nullif(t.billing_phone, ''), case when a.phone_number ~ '^[6-9][0-9]{9}$' then a.phone_number end)
from (select distinct on (tenant_id) tenant_id, email, phone_number from public.profiles
      where role = 'tenant_admin' order by tenant_id, created_at) a
where a.tenant_id = t.id;

notify pgrst, 'reload schema';

alter table public.coupons add column if not exists show_in_banner boolean not null default false;
