# Deployment & Production Setup Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior DevOps engineer experienced in deploying secure production applications.

CONTEXT:
Follow ARCHITECTURE.md, API.md, DATABASE.md and AGENTS.md. Current setup: Vercel (region `bom1`, `npm run build`, one cron at 04:30 UTC for license expiry reminders), Supabase project, GitHub Actions for the Android APK.

TASK:
Prepare/verify production deployment:
- Production build passes locally and on Vercel
- Environment variables set in Vercel (API.md §9), none committed
- Supabase production project, migrations applied in order, RLS enabled
- Domain, HTTPS, Supabase Auth redirect URLs and CORS (including `/s2c-chat.js` widget headers)
- Cron configured with `CRON_SECRET`
- Firebase service account configured
- Android CI: keystore secrets, `CRM_BASE_URL`, tag `android-v*`
- Error handling and health check (`/system-check`)
- Required external services reachable (Brevo, FCM, telephony webhooks pointing to production URLs)

RULES:
Never commit secrets or use development credentials in production. Do not destroy existing data. Verify the production build before deploying. Flag anything needing manual approval. Take a database backup before any schema change.

OUTPUT:
Deploy or prepare deployment, verify, and report configuration, env vars required, migration status, deployment URL/status and remaining manual steps.
