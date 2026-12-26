## 26 Dec 2026
- New price slabs (lib/pricing.js).
- Public coupon offers on Home and Pricing, with a discount preview in the calculator.
- Chat FAQs: Download my FAQs.
- Social links on the Contact page and footer (lib/socialLinks.js).
- Sitemap: added Refunds and Cookies pages.
- Database backup: clearer error for a wrong database URL.
- Super Admin help guide updated.

# Changes (25 Dec 2026). Run `supabase/migrations/20270103_01_field_unique_chat_roles.sql`.

1. Campaign fields: one click saves and shows one field.
2. Hourly report: admins see supervisors, team leaders and agents; supervisors now also see agents.
3. Agent Reports: follow-up columns renamed; a dash when none were due.
4. Website chat settings: Managers removed; form layout fixed.
5. Website chat campaign: download is a chat CSV (`/api/chat/export`).

# Changes (24 Dec 2026): Emailed reports. Run `supabase/migrations/20261231_01_report_emails.sql`.
1. Reports > Scheduled Exports: admins can email a daily, weekly or monthly Excel report to up to 5 addresses.
2. Needs `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` and `CRON_SECRET`. Cron: `/api/cron/report-emails` (daily, about 9 AM IST).
3. Optional `supabase/tools/report_email_timer.sql` sends at the chosen time.

# Changes (24 Dec 2026): Agent Reports. Run `supabase/migrations/20261230_01_agent_reports.sql`.
1. Reports > Agent Reports: login, calls, AHT, voicemail, non-call, wrap, follow-up SLA, utilisation leaderboard, CSV (`/api/reports/agents`).
2. Migration adds `call_logs.disposed_at`, `follow_ups.closed_at` and two triggers. History starts when it is run.
3. Secondary disposition is now saved on the call log.
4. Session & Inactivity Policy cards are compact; dormant-account setting layout fixed.
5. Website Chat Report has its own tab instead of showing under every report.

# Changes (24 Dec 2026). No DB migration.
1. Coupons: banner and payment form list every shown coupon the company can use and has not used.
   "Show to tenants" is now ticked by default. Lists refresh after changes and on window focus.
2. Follow-Ups: Call opens the Prospects call screen beside the list (1280px and wider). Calls are now logged.
3. Follow-up reminder button: bell icon and square box.
