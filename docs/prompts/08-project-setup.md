# Project Setup Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior full-stack engineer responsible for establishing production-ready project foundations.

CONTEXT:
Read PRD.md, DESIGN.md, ARCHITECTURE.md and AGENTS.md before making changes. The repo already runs on Next.js 14. Use this prompt for **a fresh clone, a staging copy, or filling gaps** (lint, formatting, env template, scripts) — not for re-creating the project.

TASK:
Check and, where missing, set up:
- Dependencies install cleanly (`npm ci`) and `npm run build` passes
- Folder structure matches ARCHITECTURE.md §7
- `.env.example` listing every variable in API.md §9 (no real values)
- Linting/formatting/type checking appropriate for JavaScript (`next lint`, optional Prettier, JSDoc checks)
- Development scripts in `package.json`
- Git-ready structure (`.gitignore` covers `.env*`, keystores, `.next`)
- Remove stray root duplicates only after confirmation

RULES:
Follow the documented architecture exactly. Inspect existing files first. Do not add unnecessary packages or build features. Never hardcode secrets. Keep the project runnable after setup.

OUTPUT:
Implement the setup, verify it runs, and briefly report what changed, commands used and decisions requiring approval.
