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
