# S2C Telecalling CRM — Project Guide

Next.js 14 (website, portal, API) + Supabase (database, login, storage) + Android app (Kotlin WebView) + Firebase push. Hosted on Vercel.

**Flow:** browser or app → `app/portal/page.js` → components → `app/api/*` → Supabase.

## Root and setup
| File | What it holds |
|---|---|
| `package.json`, `package-lock.json` | Dependencies and npm scripts |
| `next.config.js` | Next.js settings, APK download headers |
| `vercel.json` | Vercel build command and region (Mumbai) |
| `jsconfig.json` | `@/` import alias |
| `.gitignore`, `android-app/.gitignore` | Files never committed |
| `.github/workflows/android-apk.yml` | Builds the APK on GitHub |
| `supabase/schema.sql` | Database tables, keys, indexes, security policies |
| `supabase/config.toml` | Local Supabase CLI settings |
| `doc/ANDROID_APP_SETUP.md` | Android setup steps |
| `doc/TESTING_AND_PLAY_STORE.md` | Testing and Play Store checklist |
| `public/downloads/README.txt` | Note for the APK download folder |

## Pages (`app/`)
| File | What it holds |
|---|---|
| `layout.js`, `globals.css` | Common page shell and portal styles |
| `portal/page.js` | Main CRM screen: login, session, tabs, data loading |
| `signup/page.js` | New company trial signup |
| `reset-password/page.js` | Set a new password from the email link |
| `(site)/page.js` | Website home page |
| `(site)/features`, `pricing`, `contact`, `download`, `privacy`, `terms` (`page.js` in each) | Website pages |
| `(site)/layout.js`, `(site)/site.css` | Website header, footer and styles |
| `manifest.js`, `robots.js`, `sitemap.js` | Install-to-home-screen and search engine files |
| `icon.jsx`, `icon-192/route.js`, `icon-512/route.js`, `opengraph-image.jsx` | App icons and link preview image |

## API (`app/api/.../route.js`)
| Route | Purpose |
|---|---|
| `auth/session` | Login sessions: one web + one mobile per calling user |
| `auth/check-seat` | License seat check |
| `auth/verify-admin` | Old email verification check (not called) |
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
| `leads/inbound-email` | Removed feature; only returns "gone" |
| `calls` | Call history and dispositions |
| `calls/webhook` | Call events from SmartCall (secret protected) |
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

## Screens (`app/components/`)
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
| `campaign/pending-calls/QueueTemplateComposerPanel.jsx` | Message composer in queue |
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
| `prospects/ProspectFilterDrawer.jsx` | Filters |
| `reports/AgentTrackingTab.jsx` | Agent login/activity tracking |
| `reports/ChannelSendsReport.jsx` | Message counts |
| `reports/ReportChartsPanel.jsx` | Charts |
| `reports/ReportTablesAndExports.jsx`, `reportHelpers.js` | Tables, exports, calculations |

## Shared logic (`lib/`)
| File | What it holds |
|---|---|
| `supabaseClient.js`, `supabaseServer.js`, `supabaseConfig.js` | Browser connection, server connection and caller check, config |
| `mobileAuth.js` | Android app login by device token |
| `accessControl.js`, `hierarchy.js`, `leadScope.js`, `templateAccess.js` | Roles, permissions, who sees what |
| `channelCore.js`, `commChannelHelper.js`, `openChannel.js`, `logChannelSend.js` | Call, SMS, WhatsApp, email and templates |
| `deviceHandoff.js`, `fcmPush.js` | Laptop-to-phone alerts and Firebase push |
| `androidCallSync.js`, `callClassification.js`, `callOutcome.js`, `incomingCallContext.js`, `useCallTimer.js` | Call log sync, call direction/result, timer |
| `crmPhone.js`, `phoneIndia.js` | Phone number formatting |
| `dispositionConfig.js`, `useCampaignStatuses.js`, `globalDefaultsPreset.js` | Dispositions, statuses, starter setup |
| `ingestHelpers.js`, `leadOrigin.js`, `leadSampleHelpers.js`, `prospectHelpers.js` | Lead import, source, sample CSV, display |
| `crmHelpers.js`, `fetchAllRows.js`, `downloadGuard.js` | Fetch/CSV helpers, over-1000-row reads, download permission |
| `signupHelpers.js`, `activityTracker.js`, `sessionIdle.js`, `siteConfig.js` | Signup emails, admin log, idle rule, website settings |

## Android (`android-app/`)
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

## Unused files
**Safe to delete**
- `page.js` (root): old copy of `app/portal/page.js`
- `app/components/whatsapp/whatsappHelpers.js`: nothing imports it
- `app/api/leads/inbound-email/route.js`: removed feature
- `app/api/auth/verify-admin/route.js`: nothing in this repo calls it

**Confirm first (may be called from outside this repo)**
- `app/api/leads/lookup-by-phone/route.js`
- `app/api/webhook/route.js`, `app/api/calls/webhook/route.js`

## Database
`schema.sql` loads into Postgres without errors (with stand-ins for Supabase login functions). Every table the code names exists.

Tables the code does not use (keep for now): `project_fields`, `user_sessions`, `follow_ups`, `calls`, `campaign_rules`, `communication_templates`, `tenant_storage`.

Missing from `schema.sql`, so it cannot rebuild the database on its own: `current_user_role()`, `current_user_tenant_id()`, `crm_auth_tenant_id()`, `register_device_session` (code has a fallback), and the `payment-proofs` storage bucket.
