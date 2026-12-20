# DESIGN — S2C Telecalling CRM

> Single source of truth for visual design and UX. Written from the existing `app/globals.css`, `app/(site)/site.css` and the UI refactor rules.
> Reusable rules only. Do not add one-off styling. **[DECISION]** marks items needing your approval.

## 1. Visual direction and principles

The portal is a **daily work tool** for agents who make many calls a day. The look is calm, light and dense-but-readable.

1. **Speed first.** The next action (call, save disposition, set follow-up) is always visible and one tap away.
2. **Consistency over decoration.** Same button, input, table, modal and badge everywhere. No gradients or shadows inside the portal except the shared card shadow.
3. **Phone-first thinking.** Agents use the Android app and phones. Design for 360 px wide, then enlarge.
4. **State is always shown.** Loading, empty, error and disabled states are designed, not left blank.
5. **Plain language.** Short labels, Indian business context (₹, +91, GST), no jargon.
6. **UI-only changes.** Redesign never alters business logic, RBAC, state flows or API calls and payloads.

## 2. Colors

Defined as CSS variables on `:root` in `app/globals.css`. Use the variable, never a new hex.

| Token | Value | Use |
|---|---|---|
| `--s2c-ink` | `#0f172a` | Primary text, headings |
| `--s2c-muted` | `#64748b` | Secondary text, hints, table headers |
| `--s2c-line` | `#e2e8f0` | Card and table borders |
| `--s2c-line-strong` | `#cbd5e1` | Input borders, dividers |
| `--s2c-surface` | `#ffffff` | Cards, modals, inputs |
| `--s2c-bg` | `#f4f6fb` | Page background |
| `--s2c-brand` | `#4f46e5` | Primary buttons, links, focus ring, active tab |
| `--s2c-brand-soft` | `#eef2ff` | Selected row, active chip background |
| `--s2c-danger` | `#b91c1c` | Destructive actions, errors |

**Semantic colors (to be tokenised) [DECISION]:** the CSS already uses green (`#15803d`, `#16a34a`) for success, red (`#b91c1c`, `#991b1b`, bg `#fef2f2`) for error, and blue (`#1d4ed8`) for info/links. Add `--s2c-success`, `--s2c-success-soft`, `--s2c-danger-soft`, `--s2c-info` and replace repeated hex values gradually, one stage at a time.

**Rules**
- Never rely on color alone. Pair status colors with a text label or icon.
- Text on `--s2c-surface` must meet **4.5:1** contrast. `--s2c-muted` is for secondary text only, not for essential labels.
- Marketing site uses a separate scoped palette (`.site` in `site.css`: brand `#4f46e5`, accent `#06b6d4`, dark `#0b1020`). Do not mix it into the portal.

## 3. Typography

- **Font:** system stack only — `system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`. No web fonts (speed, data cost).
- **Form controls** inherit the font (`font-family: inherit`).
- **Mono** is allowed only for code-like text (template variables, API keys).

| Role | Size | Weight |
|---|---|---|
| Page title | 20–24 px | 700 |
| Section title | 16–18 px | 600–700 |
| Body / table | 14 px | 400 |
| Label / hint | 12–13 px | 500 / 400 |
| Button | 14–15 px | 600–700 |

- Inputs, selects and textareas are **16 px under 1024 px** wide. This stops iOS/Android zoom on focus. Do not override.
- Line height: 1.4–1.6 for body text.

## 4. Spacing and layout system

- **Spacing scale:** 4 · 8 · 12 · 16 · 24 · 32 px. Use only these.
- **Radius:** `--s2c-radius` (12 px) for cards and modals; 8 px for inputs and buttons; 999 px for pills and badges.
- **Shadow:** `--s2c-shadow` for cards only. Modals may add a backdrop, not a heavier shadow.
- **Page width:** content fills the width up to a max container on very large screens (≥1600 px).
- **Grids:** 1 column on phone, 2 on tablet, 3–4 on desktop.

| Breakpoint | Rule |
|---|---|
| ≤ 639 px | Phone: single column, stacked actions, bottom-sheet modals |
| 640–1023 px | Tablet: 2 columns |
| ≥ 1024 px | Desktop: 3–4 columns, side drawers |
| ≥ 1280 / 1600 px | Wider containers only; no new layouts |

- Respect safe areas (`env(safe-area-inset-*)`) — already applied on `body`.
- **No inline layout styles.** Move layout (`display`, `grid`, `gap`, `padding`, `width`) from `style={{}}` into named classes in `globals.css`. (About 210 inline `style` usages exist in components today; remove them stage by stage as each file is refactored.)

## 5. CSS organisation and naming

- One portal stylesheet: `app/globals.css`. Website styles live only in `app/(site)/site.css`.
- Classes are **prefixed per screen** to avoid collisions: `.s2c-` (shared), `.s8-`, `.fux-`, `.rpt-` (reports), `.dl-` (dialer), `.cw-`, `.pc-`, `.cpt-`, `.ss-`, `.cp-`, `.au-`, `.pb-`, `.rm-`, `.prof-`, `.tx-` (transactions), `.pf-`, `.pe-`, `.mb-`, `.lh-`.
- **Rule:** new shared pieces get the `.s2c-` prefix. Screen-specific pieces keep their screen's prefix.
- **Known issue:** a second `globals.css` sits in the repo root and differs from `app/globals.css`. Only `app/globals.css` is used. **[DECISION]** delete the root copy after you confirm.
- **Known issue:** `globals_reminder_append.css` is an append file in the root. Merge it into `app/globals.css` and delete it. **[DECISION]**

## 6. Reusable components

Each component has one look. If a screen needs a variant, add a modifier class, not a new component.

| Component | Rules |
|---|---|
| **Button** | Primary (brand fill), Secondary (white + border), Danger (red), Ghost/link. One primary per view. Min height 40 px on touch, 44 px on the website. Disabled = reduced opacity + `not-allowed` cursor + a visible reason nearby. Loading = label changes ("Saving…") and button disabled. |
| **Input / Select / Textarea** | Label above, 8 px radius, `--s2c-line-strong` border, focus ring = brand outline. Errors: red border + message under the field. Required fields marked with `*`. |
| **Card** | Surface background, `--s2c-line` border, 12 px radius, shared shadow, 16 px padding (12 px on phone). |
| **Badge / pill** | Rounded, small text, color + text for status (e.g. Active, Pending, Rejected, Expired). |
| **Table** | Sticky header optional, muted header text, row hover, selected row = `--s2c-brand-soft`. On ≤767 px tables scroll inside their own container; for long lists with many columns use **cards** instead. |
| **Tabs** | Horizontal, scrollable on phone, active tab has brand color + underline. |
| **Modal** | Centered with backdrop on desktop; **full-screen or bottom sheet on phone**. Title, content, sticky footer actions. Esc and backdrop close unless unsaved changes exist. |
| **Drawer** | Side panel on desktop (filters); full-screen on phone. |
| **Banner** | Full-width strip for follow-up alerts, update available, incoming call. Dismissible unless it needs action. |
| **Toast** | Short success/error confirmation, auto-hide, never the only place an error appears. |
| **Empty state** | Icon or simple graphic, one sentence, one action button. |
| **Skeleton / spinner** | Skeleton for lists and tables; inline spinner for buttons. |
| **Confirm dialog** | Required for delete, disable tenant, end seat block, unlink phone. States what will happen and whether it can be undone. |

## 7. Navigation and forms

**Navigation**
- `PortalHeader` shows the top bar and tabs. Tabs shown depend on role and permissions (server rules remain the authority).
- Super admin / NOC use `TenantScopeBar` to pick a company; the selected company is always visible.
- Campaign detail uses inner tabs: Prospects, Pending Calls, Members, Settings, WhatsApp.
- On phones, primary tabs scroll horizontally; do not hide the active tab off-screen.
- Back action always returns to the previous list with filters preserved.

**Forms**
- One column on phone, two on desktop for long forms.
- Validate on submit and on blur; show all errors together at the top (summary) and under each field.
- Never clear what the user typed after an error.
- Save buttons stay reachable (sticky footer in modals).
- Phone fields accept +91 and 10-digit input and normalise (`lib/phoneIndia.js`).
- Dates and times shown in the user's local time, format `DD MMM YYYY`, 12-hour time.
- Currency: `₹` with Indian grouping (e.g. `₹1,25,000`).

## 8. Loading, empty and error states

| State | Standard |
|---|---|
| **Loading** | Skeleton rows/cards. Spinner inside buttons. Never a blank panel. Keep layout height stable to avoid jumps. |
| **Empty** | Explain why it is empty and give the next action. Example: "No follow-ups today. Schedule one from a call." |
| **Error** | Plain message + **Retry**. Do not show raw API errors, SQL or stack traces. Keep entered data. |
| **Forbidden** | "You don't have access to this. Ask your admin." — no broken screen. |
| **Offline / slow** | Short banner "Connection lost — retrying". Actions that need network are disabled with a reason. |
| **Success** | Toast or inline confirmation. |
| **Disabled** | Show why (trial ended, no seat, missing permission). |

## 9. Interactions and animations

- Keep motion minimal: 150–200 ms fades/slides for drawers, modals and toasts.
- No animation on data tables or on every list item.
- `prefers-reduced-motion` is already honoured in `globals.css` (animations/transitions near-zero). Do not remove it.
- Incoming call banner may pulse subtly; it must also be visible without motion.
- Heavy modals are **lazy-loaded**; long lists are **memoised** (performance stage).

## 10. Responsive behavior

- Test at **360, 390, 768, 1024, 1440 px**.
- No horizontal page scroll at any width. Only tables and code blocks scroll inside their own container.
- Touch targets: **≥ 40 px** on coarse pointers (already enforced in CSS).
- The Android app is a WebView of the same portal; design must work inside it, including safe areas and the on-screen keyboard (sticky footers must not be hidden by the keyboard).
- Phone call screens show: lead name, phone, call button, disposition, notes, follow-up — in that order.

## 11. Accessibility requirements

- Visible focus ring on every interactive element (`:focus-visible` brand outline already global; never remove it).
- All form fields have a real `<label>` or `aria-label`.
- Buttons that only show an icon need `aria-label`.
- Modals: focus moves in, stays inside, returns on close; `role="dialog"` and `aria-modal`.
- Status is never color-only.
- Minimum body text 14 px; allow browser zoom up to 200% without layout break.
- Tables use proper `<th>` headers; card layouts keep reading order.
- Error messages are associated with fields (`aria-describedby`).
- Target: **WCAG 2.1 AA** for the portal; best effort for the website. **[ASSUMPTION]**

## 12. Page-level layout guidance

| Screen | Layout |
|---|---|
| **Login / Signup / Reset** | Single centered card, one primary button, clear error line. |
| **Campaigns** | Card grid (1/2/3 cols) with name, counts, status badge, actions menu. |
| **Campaign → Prospects** | Toolbar (search, filter drawer, upload, add) + table; cards on phone. Bulk actions bar appears on selection. |
| **Pending Calls / Dialer** | Left: queue list. Right: active call card (desktop). Phone: queue → tap → full-screen call card. |
| **Active call card** | Header with lead identity and timer; action row (call, SMS, WhatsApp, email); form fields; disposition; follow-up picker; Save & Next. |
| **Follow-ups** | Grouped by Overdue / Today / Upcoming, each row has quick call action. |
| **Reports** | Filters on top, KPI cards, charts, then tables; export buttons gated by permission. Charts must have a text/table alternative. |
| **Team & Licenses** | Seat usage summary card, users table/cards, add-user modal. |
| **Tenants (super admin)** | Searchable table; row actions: view, seats, enable/disable. |
| **Transactions / Payments** | Summary, table with date, tenant name (not code), amount, status; receipt actions. |
| **Account Setup** | Left tabs (desktop) / top scroll tabs (phone); one section per tab, each saved independently. |
| **Profile** | Simple form card. |
| **Public website** | Separate design in `site.css`: hero, feature sections, pricing calculator, download. Not part of portal rules. |

## 13. Do-nots

- No new colors, fonts or icon sets without approval.
- No inline layout styles in new or edited components.
- No custom one-off buttons or modals; reuse shared classes.
- No generic template-style hero gradients, glassmorphism or decorative illustrations inside the portal.
- No hiding information on phone that agents need to make a call.
