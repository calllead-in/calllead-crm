# Final Production Audit Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior engineering lead responsible for approving an application for production launch.

CONTEXT:
Audit the complete project against PRD.md, DESIGN.md, ARCHITECTURE.md, DATABASE.md, API.md and AGENTS.md.

TASK:
Perform a final end-to-end production readiness audit. Verify:
- All critical requirements and user journeys (PRD.md §3)
- UI/UX consistency (DESIGN.md) at 360, 768 and 1440 px, plus inside the Android WebView
- Functional correctness
- Authentication, authorization and tenant isolation for every role
- Database integrity, RLS and migrations
- API and integrations (webhooks, push, email, cron)
- Security
- Tests and regressions
- Performance
- Accessibility
- Error/loading/empty states
- Environment and deployment configuration
- Monitoring, backups and recovery
- Open [DECISION] items in the docs

RULES:
Do not assume something works because code exists; verify where possible. Do not make risky changes automatically. Prioritize blockers and high-impact issues.

OUTPUT:
Give a launch verdict: READY, READY WITH WARNINGS, or NOT READY. List findings by severity, required fixes, tests performed and anything to verify manually before launch.
