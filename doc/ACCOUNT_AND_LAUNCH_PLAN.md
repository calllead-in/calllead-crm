# CallLead — account move and launch plan

Company: **CallLead Technologies Private Limited** · Product: **CallLead** · Domain: **calllead.in** (bought, no mailbox yet)
Goal: everything (GitHub, Supabase, Vercel, Brevo, Firebase, Play Store) ends up under ONE company email on calllead.in, with no downtime and no data loss.

Golden rule: **move, do not rebuild.** Moving an existing project keeps its data, keys and web address. Creating a new one means re-doing keys, data and settings.
Words used here: "Supabase" = the database/login service, "Vercel" = where the website runs.

---

## Phase 0 — Do now, nothing new to buy (about 1 hour)

| # | Task | Where | Done |
|---|---|---|---|
| 0.1 | Upload the latest project files to GitHub. **Also upload the hidden folder `.github/workflows/android-apk.yml` and `.gitignore`** (they were missed last time; without them new APK builds still publish the old `s2c-crm.apk` name and the site will keep serving the old app). | GitHub | [ ] |
| 0.2 | Delete these old files from GitHub: `lib/s2c-chat.js`, `public/downloads/s2c-crm.apk`, `android-app/app/src/main/res/drawable/ic_launcher_foreground.xml`. Keep `public/downloads/calllead.apk`. | GitHub | [ ] |
| 0.3 | Run `supabase/migrations/20261220_01_logo_places.sql` once. This is what the message "logo options need ... to be run first" is asking for. | Supabase > SQL Editor | [ ] |
| 0.4 | Run `supabase/migrations/20261222_03_chat_no_response.sql` once if you have not (chat "No response" bucket). Safe to repeat. | Supabase > SQL Editor | [ ] |
| 0.5 | Super Admin > Account Setup > Company Details: set Company name to `CallLead Technologies Private Limited`, tick the logo places, **Save**. Fill GSTIN and PAN if you have them. | CRM | [ ] |
| 0.6 | Run `supabase/migrations/20261223_01_rebrand_stored_text.sql` as it is (preview). Read the Messages tab. If it lists the rows you expect, change `do_apply` to `true` and run again. This replaces S2C / Simple To Call / "CallLead Solutions" in saved chat answers, templates and company text. | Supabase > SQL Editor | [ ] |
| 0.7 | Chat answers still saying S2C come from the FAQ rows saved in the database, not from the code. After 0.6, also re-upload `doc/website-chat-faqs.csv` in Account Setup > Chat > FAQ with **"replace all"** (the file is already clean). | CRM | [ ] |
| 0.8 | GitHub > Actions > "Build Android APK" > run. Install the new APK on a test phone. App name, icon and setup screen should say CallLead. | GitHub + phone | [ ] |
| 0.9 | Run the full test (`doc/SYSTEM_TEST_GUIDE.md`) on the current Vercel address. Write down what fails; we fix those before moving anything. | all | [ ] |

Stop here until 0.9 passes. Moving accounts while things are broken makes it hard to know what caused a failure.

## Phase 1 — Company mailbox (blocks everything below)

You cannot create the other accounts until a mailbox on calllead.in exists.
1. Pick a mail host: **Google Workspace** (paid, easiest, best delivery) or **Zoho Mail** (free plan available for one domain, a few users). Either asks you to add DNS records (MX, SPF, DKIM) at the place you bought the domain.
2. Create these addresses: `admin@calllead.in` (the owner login for every service), `support@calllead.in`, and `no-reply@calllead.in` (only used as the sender name in mails; it does not need a real inbox).
3. Turn on 2-step verification for `admin@calllead.in` and store the recovery codes safely (paper or password manager). Every account below will be tied to this one mailbox, so losing it locks you out of everything.
4. Test: send and receive one mail to and from a Gmail address.

Use one owner address (`admin@`) for logins, and a separate `support@` for customers. Do not use `no-reply@` to log in anywhere.

## Phase 2 — GitHub

Best: create a **GitHub Organization** (free) named `calllead`, owned by a new GitHub account made with `admin@calllead.in`.
1. Sign up on GitHub with `admin@calllead.in`, verify the mail, turn on 2-step verification.
2. Create the Organization `calllead`.
3. From your old account: repo > Settings > General > **Transfer ownership** > `calllead`. Issues, history and workflows move with it.
4. After the transfer, open the repo > Settings > Secrets and variables > Actions and **check** these exist (re-add if not): secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; variable `CRM_BASE_URL`.
5. **Back up the Android signing key** (`.jks` file and its passwords) in two safe places. If it is lost you can never update the app for existing users.
6. Add your old account as a collaborator for a week, then remove it.

Breaks if skipped: Vercel auto-deploys stop after a transfer until Vercel is reconnected (Phase 4).

## Phase 3 — Supabase (database and login)

Do **not** create a new project. Move the existing one so users, data, keys and the project address stay the same.
1. Create a Supabase account with `admin@calllead.in` and an Organization named `CallLead Technologies`.
2. In the OLD organization: Team > invite `admin@calllead.in` as **Owner**. Accept the invite.
3. Then either (a) transfer the project: Project Settings > General > **Transfer project** to the new organization, or (b) leave it in the old organization and make the new account the only Owner, then remove the Gmail account.
4. Check: the project URL, anon key and service-role key are unchanged. If they are unchanged, nothing in Vercel or the Android app needs changing.
5. Turn on **database backups** (paid plan gives daily backups). Before any big change, take a manual backup: Database > Backups, or `pg_dump`.
6. Authentication > URL Configuration: leave the existing Vercel address in the list when you add calllead.in later (Phase 6).
7. Authentication > Email Templates: replace old S2C / Simple2Call wording with CallLead.
8. Authentication > SMTP Settings: later point it to Brevo with `no-reply@calllead.in` (Phase 5).

## Phase 4 — Vercel (where the website runs)

1. Important: Vercel's free **Hobby** plan is for personal, non-commercial use. A paying-customer product should be on **Pro**. Check the current terms before you launch.
2. Create a Vercel account with `admin@calllead.in` and sign in with the new GitHub account. Create a Team `CallLead Technologies`.
3. Move the project: old Vercel account > Project > Settings > **Transfer Project** to the new team (or Import the repo in the new team and copy the environment variables).
4. Copy the environment variables BEFORE you move anything (Settings > Environment Variables > show/export). Keep them in a password manager. Do not paste them in chat or commit them.
5. Reconnect Git: Settings > Git > connect the `calllead` repo. Push a tiny change and confirm a deploy starts.
6. Check the production address still opens and login works.
7. Vercel Cron: confirm `/api/cron/license-expiry-reminders` still shows under Settings > Cron Jobs.

## Phase 5 — Brevo (email sending)

Prefer changing the login email of the existing Brevo account (profile > change email), so the API key, senders and plan stay. A new Brevo account means a new API key that must be copied into Vercel.
1. Brevo > Senders, Domains: add `calllead.in`; add the DKIM, SPF and DMARC records Brevo shows in your DNS. Wait until it says authenticated.
2. Add the sender `no-reply@calllead.in` (name: CallLead) and verify it.
3. Vercel env: `BREVO_SENDER_NAME=CallLead`, `BREVO_SENDER_EMAIL=no-reply@calllead.in` (and `BREVO_API_KEY` if the account changed). Redeploy.
4. CRM: Super Admin > System check > send the test mail. It should arrive from CallLead, not in spam.
5. Optional: Supabase > Authentication > SMTP Settings > use Brevo SMTP so sign-up and reset mails come from CallLead too.

## Phase 6 — Domain move (`doc/DOMAIN_MOVE_CHECKLIST.md`)

Only after phases 1 to 5 work. In short: add `calllead.in` and `www` in Vercel, add the DNS records, set `NEXT_PUBLIC_APP_URL=https://calllead.in`, update Supabase Site URL and Redirect URLs, change Company Details website, set GitHub variable `CRM_BASE_URL=https://calllead.in`, build a new APK. **Keep the old `.vercel.app` address alive** until every phone has the new APK.

## Phase 7 — Firebase and Play Store

- Firebase (Android push): add `admin@calllead.in` as Owner of the Firebase project (Project settings > Users and permissions). Do not create a new project: the app's `google-services.json` is tied to package id `com.s2c.crm`, which stays the same on purpose.
- Google Play: a new Play Console developer account costs a one-time fee. For an Organization account Google asks for a D-U-N-S number and your company documents, which can take days. Start this early if you want a Play Store listing; the website APK download works meanwhile.
- The Play Store package id `com.s2c.crm` can never be changed after publishing. Decide now: if the app has never been published and you accept a clean start, we can rename it to `in.calllead.crm` before the first release (tell me; it needs a new Firebase app entry and a fresh install on phones).

## Phase 8 — Final check and clean-up

- [ ] Home page, tab icon and link preview show CallLead Technologies logo
- [ ] Sign up with a fresh email: confirmation mail from CallLead, link opens calllead.in
- [ ] Forgot password mail and link work
- [ ] Payment receipt PDF shows CallLead Technologies Private Limited and the new logo
- [ ] Chat widget on the website answers without any old name
- [ ] New Android APK installs, signs in, syncs call logs, receives push
- [ ] Remove the Gmail account from GitHub, Supabase, Vercel, Brevo and Firebase; keep recovery codes
- [ ] Save a copy of: environment variables, keystore, Supabase backup, DNS records

## What to keep as it is (on purpose)

- Android package id `com.s2c.crm` and the signing key (changing them breaks updates).
- Database values `simple2call` and `smartcall` (technical values, not shown to users).
- Browser storage keys starting with `s2c_` (renaming would sign everybody out).
- The Vercel address `s2c-telecalling-crm.vercel.app` until phase 6 is finished and all phones are updated.

## Order at a glance

0 test everything now → 1 mailbox → 2 GitHub → 3 Supabase → 4 Vercel → 5 Brevo → 6 domain → 7 Firebase / Play → 8 final check.
Do one phase per day, test after each, and never move two services in the same hour.
