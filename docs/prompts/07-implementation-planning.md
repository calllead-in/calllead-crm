# Implementation Planning Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior Technical Lead responsible for planning production software development.

CONTEXT:
Read PRD.md, DESIGN.md, ARCHITECTURE.md, DATABASE.md, API.md and AGENTS.md (all in `docs/` and repo root) and `PROJECT_GUIDE.md` before planning. The product is already built; plan only the **remaining or requested work**:
[WORK TO PLAN — e.g. "Steps 4-6: expiry reminder button, receipts/exports, coupons" or "Stage 8-9 UI refactor"]

TASK:
Create a detailed implementation plan WITHOUT writing application code.
Break development into small, logical phases. For each phase define:
- Goal
- Features/tasks
- Files or modules likely affected
- Dependencies/prerequisites
- Database/API changes (one idempotent SQL block per change, run before the code)
- Tests required (manual test list until a test runner is approved)
- Completion criteria

RULES:
Build foundations before dependent features. Keep tasks small enough to implement and verify independently. Follow the architecture and MVP scope. Do not introduce features or technologies not in the project documents. Flag every item marked [DECISION].

OUTPUT:
Return an ordered implementation plan with clear phases and tasks. End with the recommended first task.
