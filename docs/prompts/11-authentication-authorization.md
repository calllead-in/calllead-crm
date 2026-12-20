# Authentication & Authorization Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior security-focused full-stack engineer specializing in production authentication systems.

CONTEXT:
Follow PRD.md, ARCHITECTURE.md (§8), DATABASE.md, API.md and AGENTS.md. Auth already exists (Supabase Auth, `user_sessions`, `lib/accessControl.js`, `lib/hierarchy.js`, `lib/mobileAuth.js`). **Audit and extend; do not replace.**

TASK:
[CHANGE OR AUDIT — e.g. "add a new global staff permission", "audit session limits", "review role aliases admin/tenant_admin and team_lead/team_leader"]
Cover as relevant:
- Signup/login/logout/reset flows
- Session and token handling (one web + one mobile session, inactivity timeout)
- Protected routes and APIs
- Roles, global staff permission matrix and hierarchy scope
- Resource ownership and tenant checks
- Unauthorized / forbidden UI states
- Relevant tests

RULES:
Use the approach in ARCHITECTURE.md. Never store passwords or tokens insecurely. Never trust client-side authorization. Enforce permissions server-side. Do not expose secrets. Do not replace existing auth without justification.

OUTPUT:
Report the flow reviewed/changed, protected resources, permissions, changed files and any security concerns (note the 20-second caller cache trade-off).
