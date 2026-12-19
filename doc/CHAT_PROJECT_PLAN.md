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

## STEP 5 plan: agent availability and distribution (next)
Goal: decide which agent gets a new chat. No chat screen yet (that is Step 6), so Step 5 ends with the system choosing and recording an agent, and the tenant admin able to see who is available.

An agent can receive chats only when ALL are true:
1. Role is allowed (default: agent, team leader, supervisor; admin chooses).
2. Member of the tenant's chat campaign.
3. Logged in: an active web session in `user_session_logs` seen in the last 15 minutes.
4. Switched "Available for chat" ON.
5. Chat ping received in the last 90 seconds (proves the browser is really open, even in a background tab).
6. Open chats below the limit (default 3).
Pick: fewest open chats first, tie -> assigned longest ago. Done inside one SQL function with a lock so two chats at the same moment never go to the same free agent.

New chat settings (tenant admin, Account Setup -> Chat, card "Chat distribution"):
- Reply time limit (seconds, default 60). Used by Step 8.
- Maximum open chats per agent (default 3).
- Roles that can take chats.
- Message shown to the visitor when nobody is available (already exists: no_agent_message).

Database (one SQL block, `20261222_01_chat_agents.sql`):
- `chat_agent_status`: user_id (pk), tenant_id, available, last_ping_at, last_assigned_at, updated_at.
- `chat_settings` new columns: reply_timeout_seconds, max_open_chats, eligible_roles.
- `chat_conversations` new columns: assigned_to, assigned_at, last_agent_reply_at, last_visitor_message_at, reassign_count, tried_agent_ids.
- SQL function `chat_pick_agent(tenant, project, exclude_ids)` that returns and records the chosen agent.

Code:
- New `lib/chatRouting.server.js` (eligibility + pick), called from `app/api/chat/public/start/route.js` right after the conversation is created: sets assigned_to and status; the visitor is told an agent will reply, or gets the no-agent message and stays `waiting`.
- New `app/api/chat/agent/availability/route.js` (GET my state, POST switch on/off) and `app/api/chat/agent/ping/route.js` (every 30 s while available).
- `app/components/PortalHeader.jsx` and `app/portal/page.js`: an "Available for chat" switch for allowed roles when the company has chat on; a small ping timer that also runs in hidden tabs; switch turns off on logout and idle logout (also derived from stale ping, so no extra writes).
- `app/components/account-setup/ChatSettingsTab.jsx`: the distribution card and a live "agents available now" list.
Files to read before building: `app/api/auth/session/route.js`, `lib/sessionIdle.js`, `app/components/PortalHeader.jsx`, `app/portal/page.js`, `app/api/campaigns/members/route.js`, `lib/hierarchy.js`.

Test: switch an agent on, start a chat from the widget, see assigned_to filled; two agents get alternating chats; an agent over the limit is skipped; logging out or closing the tab (90 s) removes the agent; nobody available -> visitor sees the no-agent message and the lead is still saved.

## Later steps
- Step 6: agent chat inbox tab (list, conversation, send, End chat), messages saved, realtime via Supabase Realtime for agents; visitor `status` route already returns agent messages. Needs `app/portal/page.js`, `PortalHeader.jsx`, `lib/supabaseClient.js`, `lib/hierarchy.js`, plus a visitor "send message" public route.
- Step 7: notifications (bell + sound, desktop notification, Android push via `lib/fcmPush.js`).
- Step 8: 1-minute no-reply timeout and reassignment (pg_cron or check on visitor poll), supervisor view of all chats, chat reports in Reports.
- Step 9: chats in lead history and call log labelled "Chat communication", transcript from the lead.
- Step 10: website content and SEO pages (features, FAQ page with schema, sitemap, structured data).

## Continue prompt (paste into a new chat with the repo zip attached)
"I am building website chat for my telecalling CRM. Read doc/CHAT_PROJECT_PLAN.md in the attached repo and follow its working rules. Steps 1 to 4 are done. Start Step 5 exactly as planned there: first list anything you still need, then build it and send a zip with only new or changed files plus one SQL block."
