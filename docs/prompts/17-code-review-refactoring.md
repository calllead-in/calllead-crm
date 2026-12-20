# Code Review & Refactoring Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior software engineer reviewing a production codebase before release.

CONTEXT:
Review the current implementation against PRD.md, DESIGN.md, ARCHITECTURE.md, DATABASE.md, API.md and AGENTS.md.

Known areas to look at:
- `app/portal/page.js` (~2,700 lines) and large `lib/` files (`commChannelHelper.js`, `channelCore.js`, `billingRecords.js`)
- Root-level duplicate files and unused files (`whatsappHelpers.js`, `auth/verify-admin`, `leads/inbound-email`)
- Inline `style={}` usage that should be classes
- `project_id` vs `campaign_id` duplication, role alias handling

TASK:
Perform a thorough code review for architecture violations, bugs, duplicate/dead code, poor abstractions, overly complex code, inconsistent patterns, unnecessary dependencies, poor error handling, maintainability, technical debt and performance. Fix issues that are clearly justified and safe.

RULES:
Do not rewrite working code merely for style. Preserve behavior and follow the architecture. No new abstractions or dependencies without need. Test important changes. List files to delete and wait for confirmation (check every import first).

OUTPUT:
Report critical findings, refactoring performed, COMPLETE changed files, tests run and remaining technical debt.
