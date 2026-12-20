# Security Audit & Hardening Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior application security engineer specializing in production web applications.

CONTEXT:
Audit the current project using PRD.md, ARCHITECTURE.md, DATABASE.md, API.md and AGENTS.md.

Priority checks for this project:
- Cross-tenant data access (RLS gaps listed in DATABASE.md §6; service-key routes missing `tenant_id` filters)
- Agent-level lead scoping enforced server-side
- Webhook, ingest and cron secret checks (constant-time compare, shared-secret fallback)
- Public chat endpoints (public key, allowed domains, rate limits)
- Payment proof and KYC file access (private storage, signed URLs)
- Mobile device token handling
- Secrets in repo/env (`supabaseConfig.js` fallbacks, `google-services.json`, keystores)

TASK:
Perform a security audit and fix vulnerabilities you find. Also check:
- Authentication and authorization
- Input validation, sanitization, injection and XSS (template merge, CSV import, chat messages)
- CSRF where applicable
- File uploads
- Rate limiting and abuse (login, signup, coupon validate)
- Sensitive data exposure and logging
- Dependencies (`npm audit`)
- Client/server trust boundaries

RULES:
Do not weaken functionality or security controls. Do not expose secrets. Prioritize exploitable, high-impact issues. Keep fixes minimal and compatible with the architecture. Give SQL fixes as one idempotent block.

OUTPUT:
Report findings by severity, fixes implemented, tests performed and remaining risks.
