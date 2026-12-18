\# S2C Telecalling CRM — Handoff (Step 6c onward)



Paste this file plus the project zip (the repo AFTER you deployed ALL-LATEST-single-deploy) into a new chat and say:

\*\*"Continue from this handoff. Do Step 6c."\*\*



\## Project

Next.js 14 + Supabase + Brevo email, hosted on Vercel. Read `PROJECT\_GUIDE.md` in the zip for the file map.



\## Working rules (keep these)

\- One part at a time. Say "part X done", give only the changed files as a zip, then wait for "go".

\- Token-light: output only the files changed in that part.

\- Do not change business logic, RBAC, or existing API payloads beyond what the step needs.

\- Inline styles go into `app/globals.css` as classes. Phone: 1 column, tablet: 2, desktop: 3-4. Wide tables scroll or become cards on phones.

\- Every new DB change = a new file in `supabase/migrations/` AND appended to `supabase/schema.sql`.

\- When giving files, build on the LATEST copy of `globals.css` (never an older one) so earlier classes are not lost.

\- Vercel deployment limit was reached once: batch changes and deploy once per session; use `npm run dev` to test.

\- Roles: Super Admin = platform admin. Billing team = platform staff with NO tenant\_id. Only these two approve/decline payments. Tenant roles (supervisor, TL, agent, tenant admin) only request payments.



\## Status

| Step | What | Status |

|---|---|---|

| Stages 0-7 | UI refactor | Done |

| 4 | Expiry reminders v1 | Done (replaced by v2) |

| 4 v2 | Reminders v2: License History panel, 5/4/3/2/1-day emails, daily cron, portal alert | Done, merged |

| 5a | `transactions.transaction\_date` (migration + API + Transactions list, Verification Queue, filters) | Done |

| 5b-5d | Tenant names in files, ZIP export by tenant, receipt PDF | Done by user (confirmed from exports). Check the repo before touching billingRecords.js / pdfReceipt.js |

| Fix | PDF "approver is not defined" | Done (billingRecords.js) |

| Approve/Decline popups | Approve: start date picker. Decline: required reason | Done |

| Renewal rule | Approve extends a running license (new period starts at its end) only if user count matches; else new license from chosen date | Done |

| Fix | Decline crashed on `rpc(...).catch`; payments stuck "already processed" | Done (transactions route reverts to pending on a crash) |

| 6a | Coupons DB + API (percent only, rupee cap, start/end date, once per tenant, optional total uses) | Done |

| 6b | Coupons tab in Platform Setup (Super Admin only) | Done |

| \*\*6c\*\* | \*\*Tenant payment form coupon box, coupon on approval popup, receipts, exports\*\* | \*\*NEXT\*\* |

| 8, 9 | Account Setup / Team-Licenses / Platform Setup lazy-load + memoize; performance pass + `next build` | Pending from earlier plan |



\## Deploy checklist (once, for the bundle ALL-LATEST-single-deploy)

1\. Supabase SQL editor, run: `supabase/migrations/20261219\_02\_transaction\_date.sql`, then `20261219\_03\_coupons.sql` (both safe to re-run). Also run `20261219\_01\_license\_expiry\_reminder\_log.sql` if not yet run.

2\. Copy files over the repo, deploy once.

3\. Vercel env: `CRON\_SECRET` (long random string), `BREVO\_API\_KEY`, `BREVO\_SENDER\_EMAIL`, optional `EXPIRY\_REMINDER\_NOTIFY\_EMAIL`.

4\. Test in order: decline a payment with a reason; approve one with a start date; create a coupon in Platform Setup > Coupons; License History shows the reminder panel for Super Admin.

5\. If a payment is stuck: `update public.transactions set status='pending' where id='<id>' and status in ('rejected','processing');`



\## How coupons work (built in 6a/6b)

\- Table `coupons`: code (unique, upper), `discount\_type` ('percent'), `value` (1-100), `max\_discount\_rupees` (cap, null = none), `valid\_from`, `valid\_till` (end of day IST), `max\_uses` (null = unlimited), `one\_per\_tenant`, `tenant\_id` (lock, no UI yet), `active`.

\- Table `coupon\_redemptions`: one row per payment that used a coupon; status `applied` / `cancelled`. Declining a payment calls `release\_coupon(p\_transaction\_id)` which cancels it.

\- `lib/coupons.js`: `normalizeCouponCode`, `couponLabel`, `applyCouponToQuote(coupon, {seats, duration\_days, subtotal\_paise})`, `checkCoupon(supabase, {code, tenantId, quote})`. Safe to import in client code.

\- `GET/POST/PATCH/DELETE /api/coupons`: Super Admin only.

\- `POST /api/coupons/validate` body `{ code, tenant\_id?, seats\_added, months }` returns `{ ok, coupon:{code,label}, effect:{discount\_paise, capped, total\_payable\_paise, ...} }` or `{ ok:false, error }` (HTTP 200). Preview only, nothing is used.

\- `POST /api/transactions` accepts `coupon\_code`. The server recalculates price, saves `transactions.amount` = discounted amount and `metadata.coupon = { id, code, label, percent, max\_discount\_rupees, discount\_paise, capped, list\_price\_paise, paid\_users, paid\_days }`.



\## Step 6c plan (do in this order, confirm between)

\*\*6c-1. Tenant payment form\*\* (`app/components/TransactionSection.jsx`, the request form that uses `computeQuote`)

\- Coupon code input + "Apply" button -> `/api/coupons/validate` (send `tenant\_id` when Super Admin/Billing picks a tenant).

\- Show list price, "Coupon CODE (20% off, up to Rs 5,000)  -Rs X", new total. Say when the cap limited it. Show the error text on failure.

\- Re-validate when users or months change; "Remove" link clears it. Send `coupon\_code` in the POST body.

\- Add classes to `globals.css` (prefix `cp-`), no inline styles.



\*\*6c-2. Approval side\*\*

\- Verification Queue, Transactions table and the Approve/Decline popup: show the coupon line (code, label, discount, list price) when `tx.metadata.coupon` exists.



\*\*6c-3. Receipts and exports\*\* (`lib/billingRecords.js`, `lib/pdfReceipt.js`)

\- HTML receipt and PDF: show list price, coupon line with discount, then total paid.

\- CSV exports (Payments / ALL-RECORDS): add Coupon code, Discount columns.

\- Per-user rate on the receipt uses `metadata.list\_price\_paise` when a coupon was used.



\## Known notes

\- Cap and percent are fixed once a coupon is created (create a new one to change). Limits, dates and on/off can be edited through the API (`PATCH`); the tab only has Switch off/on and Delete (unused coupons).

\- A Billing profile that has a `tenant\_id` is treated as a tenant user and cannot approve. Clear its `tenant\_id` if needed.

\- The decline reason is stored in `transactions.metadata.rejection\_reason` but is not shown to tenants yet (optional next item).

\- Renewal rule compares the payment's user count with seats active today. Payments with free users no longer exist (percent only), so counts match as expected.

\- A stray `TransactionSection.jsx` sits in the zip root; the real one is `app/components/TransactionSection.jsx`.

\- The `supabase/migrations/` folder was missing from the first project zip; keep the files above in the repo.

