# CallLead rebrand plan

Product: **CallLead** · Company: **CallLead Technologies Private Limited** · Domain: **calllead.in**
Old names to retire: S2C, Simple2Call / Simple To Call, SmartCall, "Telecalling CRM" as a brand.

Rule: one step at a time, each step is small, can be deployed alone, and can be rolled back alone.
All new brand values live in `lib/brand.js`; later steps import from there instead of typing names.

| Step | What | Risk | Status |
|---|---|---|---|
| 1 | Logo files + `lib/brand.js` + logo on/off per place (website, app, receipts) | Low | DONE |
| 2 | Website text: header/footer name, page titles, descriptions, SEO, Open Graph image, FAQ, Terms, Privacy, Contact, Pricing, Download | Low | DONE |
| 3 | Favicon, PWA manifest (name, icons), Open Graph image, apple-touch icon | Low | DONE |
| 4 | Portal text after sign-in: portal title, help guide, "SmartCall Dialer Console", chat notifier title, system-check email | Low | DONE |
| 5 | Receipts and emails: default company name (now "Simple2call"), signup/licence-reminder emails, UPI note (`S2C 5 users 3m`), sample receipt | Medium (money paperwork) | DONE (also covers chat FAQ file and the default message variable from step 6) |
| 6 | Re-scan for anything still showing old names: downloaded file names (`S2C-...csv` now `CallLead-...csv`), doc titles | Low | DONE |
| 7 | Domain move: `NEXT_PUBLIC_APP_URL=https://calllead.in`, Vercel domain, redirect old `*.vercel.app`, Supabase auth redirect URLs, Brevo/email sender, Android `CRM_BASE_URL` | Medium (login can break if auth URLs are missed) | Code DONE; follow `doc/DOMAIN_MOVE_CHECKLIST.md` when your tests pass |
| 8 | Chat widget script `public/s2c-chat.js` -> `calllead-chat.js`. The old file stays as a small loader so websites that already embed it keep working. New chat keys start with `cl_` (old `s2c_` keys still work). | Medium | DONE |
| 9 | Android app: app name "CallLead", launcher icon, `s2c-crm.apk` -> `calllead.apk` (old link redirects), WebView user agent `CallLeadApp/` and JS bridge `CallLeadApp` (website still accepts the old `S2CApp`). Package id and signing key unchanged. Needs a new APK build to take effect. | High | Code DONE; build a new APK |
| 10 | Internal names: `CALLLEAD_WEBHOOK_SECRET` (old names still read), CSS prefix `s2c-` -> `cl-`, package name, docs. Left on purpose: localStorage keys `s2c_*` (renaming signs everyone out), device token prefix `s2cd_`, database values `simple2call` / `smartcall`, Android package id and on-device storage names. | Low value, do last | DONE (see notes) |

## Decisions needed before the risky steps
- **Android package id `com.s2c.crm`**: changing it makes Android treat it as a different app (users must reinstall, Play Store listing cannot be moved). Recommend keeping the package id and changing only the visible app name and icon, unless the app is not published yet.
- **Signing key `s2c-release.jks`**: keep as is. Renaming the file is fine; changing the key is not.
- **Old website addresses and embedded chat script**: keep working for a while after the move (redirects).
- **GSTIN and PAN** are still empty in Company Details; add them before step 5 so receipts print correctly.

## Step 1 — what changed
- Logos in `public/brand/`: `calllead-logo.png` (colour, horizontal), `calllead-logo-mono.png` (black, with "Pvt. Ltd."), `calllead-mark.png` (symbol), `calllead-icon-192.png` / `-512.png` (app icon tile).
- `lib/brand.js`: brand names, logo paths, list of logo places.
- Super Admin > Account Setup > Company Details: new "Logo" section with three tick boxes: Website, App / portal, Payment receipts. Saved with Save Company Details.
- Website header and footer, CRM header after sign-in, HTML receipt and PDF receipt show the logo when ticked; when unticked they show the old text.
- Database: run `supabase/migrations/20261220_01_logo_places.sql` once in Supabase. Until then everything shows the logo and the tick boxes cannot be saved (company details still save).
- `lib/brandLogoPdf.js` holds the receipt logo as embedded data. Regenerate it if the logo changes.

## Known limits of the Gemini logos
They are raster (PNG/JPG), so they get soft when printed large. For stationery, signboards or the Play Store, ask for an SVG or a 2000px+ version. The "Pvt. Ltd." mono version is the one meant for invoices; step 5 can switch receipts to it.

## Company renamed (20 Dec 2026)
Legal name is now **CallLead Technologies Private Limited** (was "CallLead Solutions Private Limited", which is already taken). Updated: `lib/brand.js`, logos in `public/brand/` (colour and mono now say TECHNOLOGIES), Open Graph image, embedded receipt logo `lib/brandLogoPdf.js`, `sample-receipt.pdf`, tenant-name fallbacks, docs. Saved company details in the database are updated by `supabase/migrations/20261223_01_rebrand_stored_text.sql` or by editing Company Details in the CRM.
