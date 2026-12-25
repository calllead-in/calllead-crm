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
