# Website Chat: project plan and hand-over notes

Keep this file in the repo. If a chat with Claude runs out, start a new chat, attach the repo zip, and paste the
"Continue prompt" at the bottom. Everything needed to carry on is below.

## Working rules (always)
- One step per message. Do not break existing features; add only new code. Edit existing files only where a step says so.
- Each step: a zip with ONLY new or changed files (same paths as the repo). Any database change is ONE SQL block in `supabase/migrations/`, run in Supabase before copying files.
- After each step: a short "please test" list. Stop at any step with something that works.
- Generic for every tenant: no code specific to our own website. Our own site is just another tenant that pastes the script tag.
- Free plan limits: no per-minute Vercel cron; Supabase pg_cron or check-on-poll instead.

## How it works today (Steps 1 to 4 done)
- Tenant admin: Account Setup -> Chat tab. Turn chat ON (creates the "Website Chat" campaign and starter FAQs), set bot name, greeting, colour, allowed websites, manage FAQs, copy the script tag.
- The tenant's `public_key` (`s2c_...`) is created once and never changes. The tenant pastes
  `<script src="https://APP/s2c-chat.js" data-key="KEY" async></script>` on their website once.
- Visitor: bot answers FAQs (keyword matching, no AI), small talk (hi, thanks, bye, Hinglish), typing suggestions (up to 3 matching questions), related questions after every answer. "Talk to an agent" asks name, phone, email, creates the lead (lead_origin `chat`, source `website_chat`, in the chat campaign; same phone reuses the lead) and a conversation (status `waiting`). The widget then polls for agent messages every 3 s.
- Visitors never touch the database: all public routes use the service key, check the public key, the tenant's allowed websites (own host always allowed), and rate limits (database counted, memory for typing suggestions). The visitor's private token is stored only as a SHA-256 hash.

## Database (Supabase)
- `chat_settings` (per tenant): enabled, public_key, project_id (chat campaign), bot_name, greeting, theme_color, allowed_domains, ask_email, no_agent_message.
- `chat_faqs`: tenant_id, question, answer, keywords, is_active, sort_order (max 500 per tenant).
- `chat_conversations`: tenant_id, project_id, lead_id, status (waiting | active | ended), visitor_token_hash, visitor_token (holds the hash; older column), visitor_name/phone/email, source_url, created_at, updated_at. The Step 1 table had extra required columns; migration `20261221_02` makes unknown ones optional.
- `chat_messages`: tenant_id, conversation_id, sender_type (visitor | agent | system | bot), sender_id, body, created_at.
- `chat_rate_events`: rate_key, created_at (rate limiter).
- Migrations: `20261220_01_chat_foundation.sql` (Step 1, run by hand), `20261221_01_chat_public.sql`, `20261221_02_chat_conversation_fix.sql`.

## Files by step
- Step 1: chat settings API `app/api/chat/settings/route.js`, `lib/chatAuth.server.js`, `app/components/account-setup/ChatSettingsTab.jsx`.
- Step 2: `app/api/chat/faqs/route.js`, `app/components/account-setup/ChatFaqSection.jsx`, `lib/chatFaq.js` (matcher, CSV reader, STARTER_FAQS, typing suggestions, related questions).
- Step 3: `lib/chatPublic.server.js`, `app/api/chat/public/{config,ask,start,status,suggest}/route.js`, `public/s2c-chat.js` (widget, Shadow DOM), `app/embed/chat/page.js`, header block in `next.config.js`.
- Step 4 (generic): `lib/chatSmallTalk.js`, starter FAQs seeded when chat is first switched on, example and related question chips.

## Facts about the existing app (needed for Steps 5 to 9)
- Portal tabs are chosen per role in `app/portal/page.js` (role -> tab list). `PortalHeader.jsx` renders the tab strip.
- Login sessions: `app/api/auth/session/route.js` (actions login, validate, heartbeat, logout), table `user_session_logs` (status active, device_type web or mobile, last_seen_at). The portal sends a heartbeat but SKIPS it while the browser tab is hidden; agents with chat on need their own ping that runs in a hidden tab.
- Idle rule: `lib/sessionIdle.js` (15 minutes).
- Campaign membership: table `campaign_members` (project_id, user_id, member_role), API `app/api/campaigns/members/route.js`.
- Roles: tenant_admin, admin, manager, supervisor, team_leader/team_lead, agent. Hierarchy helpers in `lib/hierarchy.js` (`reports_to`).
- Push: `lib/fcmPush.js`, `app/api/mobile/incoming-call/route.js`, `app/components/IncomingCallBanner.jsx`.
- Cron example: `app/api/cron/license-expiry-reminders/route.js`, `vercel.json`.
- Calls and lead history: `app/api/calls/route.js`, `lib/callClassification.js`, `app/components/prospects/ProspectCallWorkspace.jsx`.

## Status (update this table after every step)
| Step | What | State |
|---|---|---|
| 1 | Database and chat settings | Done and deployed |
| 2 | FAQ management (CSV upload, test box) | Done and deployed |
| 3 | Public bot and embeddable widget | Done and deployed |
| 4 | Generic polish: starter FAQs, small talk, typing suggestions, related questions, save-error fix | Built (`s2c-chat-step4b-fixes.zip`); waiting for deploy (Vercel limit, 19 Dec 2026) |
| - | System check page `/system-check` and `doc/SYSTEM_TEST_GUIDE.md` | Built, deployed, working |
| 5 | Agent availability and distribution | Done and tested (20 Dec 2026) |
| 5a | Fix: "Talk to an agent" button hidden by an old saved chat; repeat chats from the same phone replace the old open one | Done |
| 6 | Agent chat inbox and two-way messages (6A and 6B built together, fast polling instead of Realtime) | Done and working (live two-way messages confirmed 20 Dec 2026; fixes 8b to 8g) |
| 7 | Notifications | Built; bell and list working; sound, desktop alert and Android push still to be tested |
| 8 | Reply timeout, reassignment, supervisor view, reports | Built; list, End chat and timeout working after fixes 8b to 8g; supervisor all-chats view and chat report still to be tested |
| 9 | Chats in lead history ("Chat communication" with transcript) | Built (`s2c-chat-step9.zip`); no SQL; waiting for owner testing. Chats are read from `chat_conversations` and `chat_messages`; nothing is written to `call_logs` (its strict call checks would pollute call reports) |
| 9b | Chat buckets (Active / No response / Closed), agent folders for supervisors, hierarchy-based visibility, extended chat report, no-response chats continue as a new linked chat | Built (`s2c-chat-step9b.zip`); needs ONE SQL: `supabase/migrations/20261222_03_chat_no_response.sql`; waiting for owner testing |
| 10 | Our own website as a chat tenant (10-chat): ready FAQ file `doc/website-chat-faqs.csv` (164 questions), `SiteChatWidget` in `app/(site)/layout.js` switched on by env `NEXT_PUBLIC_SITE_CHAT_KEY`, setup guide `doc/WEBSITE_CHAT_SETUP.md` | Built (`s2c-chat-step10.zip`); no SQL; waiting for owner setup and test |
| 10A | Website content: new home page (feature explorer, chat section, calculator, FAQ), features with Chat, use-cases, FAQ page; contact details read from Super Admin company details (no env vars); chat key env `NEXT_PUBLIC_SITE_CHAT_KEY` | Built (`s2c-chat-step10a.zip`); waiting for owner test. Screenshots still to add |
| 10B | SEO and structured data | Pending |
Pending: 6 steps, 8 deliveries if 6 and 10 are split. Setting reminders: `WEBHOOK_SECRET` not set yet (call webhook not in use).

## STEP 5 plan: agent availability and distribution
Goal: the system decides which agent gets a new chat and records it. No chat screen yet (Step 6). Ends with: agents can switch "Available for chat", the admin sees who is available, and a new website chat gets an assigned agent.

### Rules
An agent can receive a chat only when ALL are true:
1. Role is allowed. Default: agent, team_leader, team_lead, supervisor (tenant admin can change).
2. Active member of the tenant's chat campaign (`campaign_members`, project = `chat_settings.project_id`).
3. Profile is active (`profiles.is_active`) and has a not-logged-out web session (`user_session_logs`, device_type web, status active).
4. Switched "Available for chat" ON.
5. Chat ping received in the last 120 seconds (proves the browser is open, even in a background tab; the normal heartbeat skips hidden tabs).
6. Open chats (status waiting-for-reply or active, assigned to them) below the limit (default 3).
Pick: fewest open chats, tie -> assigned longest ago. Done in ONE SQL function with a per-tenant advisory lock, so two chats started at the same moment never pick the same slot.
The chat ping does NOT refresh the login session, so the 15-minute idle sign-out (`lib/sessionIdle.js`) still works; signing out stops the ping and the agent becomes unavailable within 120 seconds. Logout also sets available = false straight away.

### Defaults to confirm (change before building if you want different)
max open chats per agent 3; reply limit 60 s (used in Step 8); ping every 30 s, stale after 120 s; availability stays ON across a page refresh but turns OFF at logout or idle sign-out; admin and tenant_admin can see the live list but do not receive chats unless added to the role list.

### As built
Database `supabase/migrations/20261222_01_chat_agents.sql` (idempotent):
- Uses the EXISTING table `chat_agent_presence` (user_id, tenant_id, is_available, last_seen_at, last_assigned_at). No new table. Real column lists of all chat tables were checked against the owner's database on 19 Dec 2026.
- `chat_settings` + `reply_timeout_seconds` (60), `max_open_chats` (3), `eligible_roles` (agent, team_leader, team_lead, supervisor).
- `chat_conversations` already had assigned_to, assigned_at, last_visitor_message_at, last_agent_message_at, ended_at, ended_by, end_reason, transferred_from, transfer_count. Status values now allowed: waiting, assigned, active, ended, closed, transferred. `chat_messages.sender_type`: visitor, agent, system, bot.
- Function `chat_pick_agent(tenant, project, conversation, exclude)`: locks per company, picks fewest open chats then longest since last chat, records the assignment, status `assigned`. Check-in is "stale" after 120 s (the browser ping runs every 25 s).
Code: `lib/chatRouting.server.js`; `app/api/chat/agent/{availability,ping}/route.js`; `app/api/chat/agents/route.js` (admin live list); `app/components/ChatAvailability.jsx` (header switch, no change needed in `app/portal/page.js`); edits to `PortalHeader.jsx`, `app/api/auth/session/route.js` (web logout switches availability off), `app/api/chat/settings/route.js`, `ChatSettingsTab.jsx` (distribution fields + "Agents for chat" list), `app/api/chat/public/start/route.js` (assigns an agent; visitor is told the agent's first name, or the no-agent message).

### Files Claude must read before building (all in the repo zip; no upload needed)
`app/api/auth/session/route.js`, `lib/sessionIdle.js`, `app/components/PortalHeader.jsx`, `app/portal/page.js` (heartbeat around line 640, logout near line 270, tab rules near line 315), `app/api/campaigns/members/route.js`, `lib/hierarchy.js`, `supabase/schema.sql` (profiles, campaign_members, user_session_logs columns).
Needed from the owner: the column lists of the five `chat_*` tables (query in the Continue prompt below) and the Step 1 SQL if still available.

### Test list
1. Agent in the chat campaign switches ON: status shows available; another role or a non-member cannot switch on.
2. Start a chat from the widget: conversation gets assigned_to and status `assigned`.
3. Two available agents: chats alternate; an agent at the limit is skipped.
4. Close the tab for over 90 s, or log out: the agent stops receiving chats.
5. Nobody available: visitor sees the no-agent message, lead still saved, status `waiting`.
6. Admin sees the live list in Account Setup -> Chat.

## STEP 6 as built (6A + 6B together)
No SQL. Agent screen polls the chat list every 4 s and the open chat every 2.5 s; the visitor widget polls every 3 s. Supabase Realtime was NOT used (no publication or policy changes); it can be added with Step 7.
Agent side: `lib/chatAgent.server.js` (auth, ownership check, tolerant update), `app/api/chat/agent/{conversations,messages,send,end}/route.js`, `app/components/ChatInbox.jsx`, `lib/chatClient.js`. Portal: `app/portal/page.js` adds a "Chat" tab only for people eligible for chat (small additions: dynamic import, `chatTabOn` effect, `headerTabs`, one render block); `PortalHeader.jsx` icon only.
Visitor side: `app/api/chat/public/send/route.js`; `public/s2c-chat.js` sends typed text to the agent once a request is open.
Agents see only chats assigned to them; supervisor/admin all-chats view is Step 8.

## STEP 6 original plan (kept for reference)
6A (inbox, polling): new portal tab "Chat" (add to `ALL_WORKSPACE_TABS` and `ROLE_DEFAULT_TABS` in `app/portal/page.js`, shown only when chat is on): list of my chats (waiting/assigned/active/ended), open a chat, see customer details (name, phone, email, page URL, link to the lead), send a reply, End chat. New `app/components/ChatInbox.jsx`, `app/api/chat/agent/{conversations,messages,send,end}/route.js`. Every message stored in `chat_messages`. First agent reply sets status `active` and `last_agent_reply_at`. Quick-reply buttons from the tenant's FAQs.
6B (live): visitor can type messages while waiting (new public route `app/api/chat/public/send/route.js` with the visitor token; widget gets a message box in agent mode and shows "agent is typing" optional); agents get instant updates via Supabase Realtime (pattern already used in `app/components/IncomingCallBanner.jsx`, channel on `postgres_changes`); SQL adds `chat_messages` and `chat_conversations` to the `supabase_realtime` publication plus read policies so an agent only sees their tenant's chats; visitor keeps polling `status` every 2 to 3 s.
Tests: reply appears for the visitor within 3 s; visitor message appears for the agent instantly; ending a chat shows "chat ended" in the widget; an agent cannot open another agent's or another tenant's chat.

## STEP 7 as built
No SQL. Bell in the portal header (`app/components/ChatNotifier.jsx`, mounted in `PortalHeader.jsx` next to the chat switch): checks `app/api/chat/agent/alerts/route.js` every 5 s; red count = my chats waiting for a reply; sound (two soft tones, mute button saved in the browser) for a new chat, and for a visitor message when the Chat screen is not in view (once per chat per 30 s); desktop notification when the tab is hidden or not focused (permission asked by an "Enable alerts" button); count in the tab title while hidden. Browsers slow timers in long-hidden tabs (about once a minute), so a desktop alert can be late; Web Push with a service worker is not built.
Android: `lib/chatNotify.server.js` + `sendAndroidNotice` in `lib/fcmPush.js` send a plain FCM notification (no data, so the current APK needs no change and never mistakes it for a call action) to the agent's latest linked phone: one at new assignment (`public/start`), one per visitor message at most every 30 s (`public/send`, uses `chat_rate_events`). Tap opens the app. Needs the existing Firebase env vars. Optional later: deep link to the Chat tab (needs an APK change).

## STEP 7 original plan (kept for reference)
In-portal bell + sound on new assigned chat and new visitor message (`app/components/ChatNotifier.jsx`, mounted in the portal), desktop browser notification when the tab is in the background (permission asked from the chat switch), Android push through `lib/fcmPush.js` (new helper `sendChatNotification`, uses the existing device-token storage behind `app/api/mobile/incoming-call/route.js` and shows in `app/components/MobileActionInbox.jsx`). Quiet rules: one push per new chat, not per message within 30 s.
Tests: chat assigned -> sound and badge; background tab -> desktop notification; app closed -> Android push opens the chat.

## STEP 8 as built
Message fix: `chat_messages` may have an older layout, so saving and reading messages now goes through `lib/chatMessages.server.js` (drops missing columns, tries `message`/`content`/`text` for the body, reads any layout, returns the real database error as `detail`). `supabase/chat_messages_repair.sql` makes the table match (run once).
Timeout: `lib/chatSweep.server.js`. An `assigned` chat with no agent reply after `reply_timeout_seconds` is claimed atomically, moved to the next free agent (excluding the agent who missed it and `transferred_from`; max 3 moves via `transfer_count`), with a system note and an Android push. If nobody else is free it stays with the same agent, a "Reply overdue" note is added once, and the bell turns red. Also assigns `waiting` chats (under 30 min old) as soon as an agent becomes available. No cron and no SQL: runs from the agent bell check (`agent/alerts`, every ~5 s) and the visitor status poll (`public/status`). pg_cron is optional later.
Supervisors (roles tenant_admin, admin, manager, supervisor, team_leader, team_lead): Chat tab shows a "My chats | All chats" switch; all-chats is read only (`agent/conversations?scope=all`, `agent/messages` allows reading any company chat). Company-wide, not limited by hierarchy.
Reports: `app/api/chat/reports/route.js` + `app/components/reports/ChatReport.jsx` (at the bottom of the Reports tab): chats, answered, not answered, moved, avg first reply, avg chat time, by agent and by day (India time), CSV download.

## STEP 8 original plan (kept for reference)
- 60 s rule (`reply_timeout_seconds`): if an `assigned` chat has no agent reply, hand it to the next eligible agent (exclude `tried_agent_ids`, increment `reassign_count`); if nobody else is free, warn the agent and keep the chat `waiting`. Runs by Supabase `pg_cron` every minute (Vercel free plan cannot run a per-minute cron), with a fallback check whenever the visitor polls `status`. Migration `20261223_01_chat_timeout.sql`, route `app/api/chat/cron/sweep/route.js` protected like `app/api/cron/license-expiry-reminders/route.js`.
- Waiting chats are picked up when an agent switches ON or finishes a chat.
- Supervisor and admin "All chats" view (status, agent, waiting time) with a manual reassign button.
- Reports: chat counts, first response time, handled / missed / reassigned per agent and per day in `app/components/ReportsSection.jsx` and `app/api/reports/route.js` (add a chat block; do not change existing numbers).
Tests: ignore a chat for 60 s -> it moves to another agent; no free agent -> warning; reports match the inbox.

## STEP 9 plan: chats in lead history and call log
Each chat is saved against the lead and the chat campaign as a "Chat communication" entry (type `chat`, channel label in `lib/callClassification.js` and `lib/callOutcome.js`, badge in `app/components/CallSourceBadge.jsx`), with duration, agent, outcome, message count and a transcript viewer opened from `app/components/prospects/ProspectCallWorkspace.jsx`. `app/api/calls/route.js` returns chat rows with the call log (read only; calls themselves unchanged). Ending a chat (agent or timeout) writes the entry once. Migration for any new columns or a `chat_conversation_id` on the call log table.
Tests: finish a chat -> it appears in the lead's history and the call log with the transcript; existing calls look the same as before.

## STEP 10 plan: website content and SEO (10A, 10B)
10A pages: expanded feature pages (lead management, calling, Android app, WhatsApp and SMS, reports, licences and coupons, chat), use-cases page, FAQ page. Files: everything in `app/(site)/`, `lib/siteConfig.js`, `app/(site)/site.css`.
10B SEO: page titles and descriptions per page, FAQ page marked up for Google (FAQPage JSON-LD), SoftwareApplication/Organization structured data, `app/sitemap.js`, `app/robots.js`, `app/opengraph-image.jsx`, internal links and image alt text.
Needs from the owner: real product wording, pricing (or "contact us"), screenshots, and the company's legal and contact details.

## Continue prompt (paste into a new chat with the repo zip attached)
"I am building website chat for my telecalling CRM. Read doc/CHAT_PROJECT_PLAN.md in the attached repo and follow its working rules and its Status table. Start from the first step marked NEXT, exactly as planned there: first list anything you still need, then build it and send a zip with only new or changed files plus one SQL block. After you finish, update the Status table in that file."

Helpful to attach: the latest repo zip, and the result of this query run in the Supabase SQL editor:
select table_name, column_name, data_type, is_nullable from information_schema.columns where table_schema='public' and table_name like 'chat_%' order by table_name, ordinal_position;


## Lessons from the live fixes (20 Dec 2026) - keep these rules
- Next.js 14 caches server-side fetch calls, including Supabase reads. `lib/supabaseServer.js` now forces `cache: "no-store"` for the service client, and chat routes export `fetchCache = "force-no-store"`. Any NEW server Supabase client must do the same, or lists show old data until the next deploy.
- Never compare timestamp text (Postgres drops trailing zeros). Use Date.parse, and remove repeats by message id.
- Every browser request for chat screens must have a timeout and one request in flight at a time (`lib/chatClient.js`, `ChatInbox.jsx`).
- The reply-timeout sweep (`lib/chatSweep.server.js`) is throttled: once per 10 s per company, and a chat is moved at most once per 60 s.
- "My chats" and the bell use `assigned_to = me` (same rule as the header count).

## STEP 9 as built: lead history
- `app/api/chat/lead-history/route.js`: `?lead_id=` lists the lead's website chats (start, duration, agent, outcome, message counts); `?conversation_id=` returns one transcript. Same company only. Read only.
- `app/components/prospects/LeadChatHistory.jsx`: "Chat communication" panel with expandable transcripts. Renders nothing when the lead has no chats.
- `ProspectCallWorkspace.jsx`: one import and one line `<LeadChatHistory leadId={lead?.id} />` between the History block and the Call block.
- Outcome rule: Open / Not answered (ended, no agent message) / Answered / Answered, ended by agent.
- Not done on purpose: no row in `call_logs`. If the owner wants chats inside the main History list too, add a merge in the workspace later.

## STEP 9b as built: buckets, folders, hierarchy, report
- SQL (run first, safe to repeat): adds `chat_conversations.end_reason`, `ended_by`, `parent_conversation_id`.
- Buckets: Active (not ended), No response (ended with `end_reason = no_response`), Closed (any other ended). The agent's chat header has "No response" and "End chat" buttons.
- Customer writes again after "No response": `app/api/chat/public/send/route.js` creates a NEW chat (same lead, same agent, `parent_conversation_id` = old chat, system note) and returns its id; the widget switches to it. The visitor's status call returns `quiet` (not `ended`) for such chats so their window stays open.
- Visibility follows `profiles.reports_to`: `chatScopeAgentIds` in `lib/chatAgent.server.js` (cached 30 s). tenant_admin and admin see the whole company; supervisor, team leader and manager see themselves and everyone below them. Used by the all-chats list, opening a chat, and the report.
- Inbox: tabs with counts; in "All chats" a folder row per agent with active/no response/closed counts.
- Report (`ChatReport.jsx`, `app/api/chat/reports/route.js`): Open, No response, Closed columns per agent and per day, CSV included.
- Lead history shows "No response" as the outcome.

## STEP 10 (chat part) as built: our own website as a tenant
- No SQL. `app/components/SiteChatWidget.jsx` renders the normal script tag (`/s2c-chat.js`, `data-key`) on the marketing pages only (`app/(site)/layout.js`, one import and one line). The portal and signup pages do not get it.
- The key comes from the Vercel env var `NEXT_PUBLIC_SITE_CHAT_KEY` (the tenant's `s2c_...` public key). Empty = nothing loads. Redeploy after setting it, because `NEXT_PUBLIC_` values are fixed at build time.
- The site's own host is always an allowed website. When the custom domain is bought, add it under Allowed websites in the Chat tab.
- FAQ file: `doc/website-chat-faqs.csv`, 164 questions about the product, price, trial, payments, security, campaigns, calling, messaging, Android app, reports and chat. Answers use only facts from the repo (pricing from `lib/pricing.js`). Re-check them whenever prices or features change.
- Full steps: `doc/WEBSITE_CHAT_SETUP.md`.
