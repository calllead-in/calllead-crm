# Production Monitoring & Maintenance Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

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
