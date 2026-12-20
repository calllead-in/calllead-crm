# AGENTS.md — Rules for coding agents on S2C Telecalling CRM

Read `docs/PRD.md`, `docs/DESIGN.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/API.md` and `PROJECT_GUIDE.md` before changing code. If a document and the code disagree, stop and ask.

## 1. Always
1. **Inspect first.** Open the relevant files, their imports and their callers before editing.
2. **Reuse.** Use existing components, `lib/` helpers and CSS classes. Do not create a second way to do the same thing.
3. **Small, focused changes.** One task per change. No unrelated edits, renames or reformatting.
4. **Ask when blocked.** If a requirement is ambiguous or a decision is marked **[DECISION]** in the docs, ask. Do not silently change requirements.
5. **Keep the project building.** `npm run build` must pass (Vercel fails on build errors).
6. **Report** changed files, what was tested and remaining risks.

## 2. Project stack and structure
- Next.js 14 App Router, JavaScript (`.js`/`.jsx`), React 18.3, Supabase, Vercel, Kotlin Android WebView.
- Pages: `app/`. API: `app/api/<resource>/route.js`. Screens: `app/components/<area>/`. Shared logic: `lib/`. Styles: `app/globals.css`. SQL: `supabase/`.
- Import alias: `@/` (see `jsconfig.json`).
- Do not grow `app/portal/page.js`. Put new logic in components or `lib/`.
- Do not edit root-level duplicate files (`globals.css`, `TransactionSection.jsx`, `chatFaq.js`, `chatPublic.server.js`). Use the copies in `app/` and `lib/`.

## 3. Code quality and naming
- Components: `PascalCase.jsx`. Helpers: `camelCase.js`. Routes: lowercase folders.
- CSS classes use the screen's prefix (see `DESIGN.md` §5). New shared classes use `.s2c-`.
- Functions do one thing; extract a helper when logic repeats 3 times.
- No dead code, commented-out blocks or `console.log` left behind.
- Comments explain **why**, in plain English.

## 4. UI rules (current refactor)
- **UI-only changes** unless the task says otherwise: do not change business logic, RBAC, state flows, API calls or payloads.
- Move inline layout styles (`style={{}}`) into named classes in `app/globals.css`.
- Grids: 1 column phone, 2 tablet, 3–4 desktop. Wide tables scroll or become cards on phones. Modals are full-screen or bottom sheets on phones.
- Every screen has clear loading, empty, error and disabled states.
- Output **complete files** for every file changed in a batch (no partial snippets), unless asked for a diff.

## 5. Dependencies
- Current runtime dependencies: `@supabase/supabase-js`, `next`, `qrcode`, `react`, `react-dom`. Do not add packages without approval.
- No UI libraries, state libraries or ORMs.

## 6. Type safety and validation
- The project is JavaScript. Validate every API input on the server (type, length, allowed values). Add JSDoc types for new shared helpers.
- Never trust client-sent `tenant_id`, `role` or `user_id`; derive them from the verified caller.

## 7. Error handling
- API: return `{ error }` with the correct status. No stack traces or raw database errors to the client.
- UI: plain message + retry; keep what the user typed.
- Side effects (push, email, logs) must never break the main action.

## 8. Security and secrets
- Never hardcode, print or commit secrets. Service key is server-only and never uses `NEXT_PUBLIC_`.
- Never commit `.env*`, `*.jks`, `*.keystore`, `s2c-signing-secrets.txt`.
- Do not weaken auth, RLS or validation to make something work.
- Enforce authorization on the server on every route. Add the `tenant_id` filter on every service-key query.
- Respect `hide_phone_numbers` and `download_data` in responses and exports.

## 9. Database and API access
- Follow `docs/DATABASE.md`. Every new table has `tenant_id`, RLS enabled, policies and a purpose-driven index.
- Database changes are **one idempotent SQL block** in `supabase/migrations/` (`YYYYMMDD_NN_name.sql`), run in Supabase **before** the code that needs it. Never drop columns in the same release that stops using them.
- Follow `docs/API.md` conventions. Do not change an existing route's payload shape.
- Before deleting any file, search for every import and reference (a past deletion of `LeadRecordings` broke the Vercel build). List files to delete, then wait for confirmation.

## 10. Testing
- No automated tests exist yet. For every change, give a short **manual test list** (login role, steps, expected result).
- For new API logic, add tests once a runner is approved. Test tenant isolation, permissions and failure cases first.
- Do not modify behaviour just to make a test pass.

## 11. Documentation
- Update `PROJECT_GUIDE.md` when you add, move or remove a file.
- Update the relevant `docs/*.md` when behaviour, schema or API changes.

## 12. Git and change discipline
- Small commits, one purpose each, clear message (`area: what changed`).
- Never commit build output, secrets or large binaries.
- No force-push to `main`. Android release tags: `android-vX.Y.Z`.
- Deliver changes as only the new/changed files, same paths as the repo.

## 13. Working style with the owner
- The owner is on a limited token budget. Be concise. Work **one stage per message**, then stop and wait for "next".
- Do not rewrite unrelated code. Do not add features that are not in the PRD.
