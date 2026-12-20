# Move to calllead.in — checklist

Do this only after the full test on the current Vercel address passes.
Order matters: add the new address first, switch things over second, retire the old address last (or never, see section 6).

## 1. Vercel — add the domain
1. Project > Settings > Domains > Add `calllead.in`. Also add `www.calllead.in` and set it to redirect to `calllead.in`.
2. At the place where you bought the domain, add the DNS records Vercel shows (usually an A record `76.76.21.21` for `calllead.in` and a CNAME for `www`). Wait until Vercel shows "Valid Configuration" (minutes to a few hours).
3. Do NOT set the old `*.vercel.app` address to redirect yet (see section 6).

## 2. Vercel — environment variables (Settings > Environment Variables, Production)
| Variable | New value |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://calllead.in` |
| `COMPANY_WEBSITE` | `https://calllead.in` (or leave empty) |
| `COMPANY_NAME` | `CallLead Technologies Private Limited` (or leave empty) |
| `BREVO_SENDER_NAME` / `SMTP_FROM_NAME` | `CallLead` |
| `BREVO_SENDER_EMAIL` / `SMTP_FROM` | an address on calllead.in, e.g. `no-reply@calllead.in` (see section 4) |

After changing variables, **Redeploy** (the `NEXT_PUBLIC_` ones are baked in at build time).
Then in the CRM: Account Setup > Company Details > change Website from `https://dialvani.com` to `https://calllead.in` and Save.

## 3. Supabase — login addresses (Dashboard > Authentication > URL Configuration)
- Site URL: `https://calllead.in`
- Redirect URLs, keep the old one and add: `https://calllead.in/**`, `https://www.calllead.in/**`, `https://s2c-telecalling-crm.vercel.app/**`
- Check Authentication > Email Templates: replace any "the old product name" wording in the confirm-signup and reset-password mails with CallLead.

If this step is missed, sign-up confirmation and password-reset links fail.

## 4. Email sender (Brevo)
1. Brevo > Senders, Domains > add the domain `calllead.in` and add the DKIM and SPF records Brevo shows to your DNS.
2. Add the sender address you chose in section 2 and verify it.
3. In the CRM: Super Admin > system check > send the test email, confirm it arrives and says CallLead.

## 5. Android app
- GitHub > repo > Settings > Secrets and variables > Actions > Variables: `CRM_BASE_URL` = `https://calllead.in`, then run the APK workflow.
- Phones that already have the old app are built to talk to the old Vercel address. They keep working only while that address stays alive. Ask users to install the new APK.
- The in-app address check in the app uses the build address, so a new APK is required for the new domain.

## 6. Old Vercel address
Keep `s2c-telecalling-crm.vercel.app` running (do not disable or blanket-redirect it) until every phone has the new APK, because installed apps call it directly and a redirect can break their background call sync. Browser users can be told to use calllead.in.

## 7. Final test on calllead.in
- Home page shows the CallLead logo, tab icon and link preview.
- Sign up with a fresh email: confirmation mail arrives from CallLead and its link opens calllead.in.
- Sign in, "Forgot password" mail and link work.
- Payment screen QR / receipt PDF shows CallLead and calllead.in.
- Website chat widget (if used) still loads and connects.
- Android: new APK signs in and call log sync works.

## 8. Code switched for this move
- Signup email fallback address and Android build default now `https://calllead.in`.
- `supabase/config.toml` (local config only) lists the new addresses. The hosted project is set in the dashboard (section 3).
