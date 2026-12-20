# Debugging / Root Cause Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior debugging engineer responsible for diagnosing production-quality software issues.

CONTEXT:
Follow the project's architecture, code and AGENTS.md. Stack: Next.js 14 on Vercel, Supabase, Android WebView.

PROBLEM:
[ERROR / BUG / LOG / SCREENSHOT — include role, tenant, device, steps, Vercel log or browser console text]

TASK:
Investigate systematically.
1. Reproduce or trace the failure.
2. Inspect relevant code, logs, data and dependencies (check RLS, role/permission checks, missing env vars, stale caller cache, deleted-but-still-imported files).
3. Identify the actual root cause.
4. Explain why it happens.
5. Implement the smallest correct fix.
6. Test the fix and check for regressions.

RULES:
Do not guess or randomly patch. Do not hide errors, weaken validation, remove tests or change unrelated functionality. Preserve existing behavior unless the bug requires otherwise. If evidence is insufficient, state what is missing.

OUTPUT:
Report root cause, fix, COMPLETE changed files, tests performed and remaining risk.
