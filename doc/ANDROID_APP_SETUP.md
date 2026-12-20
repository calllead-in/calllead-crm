# Android app - setup in 6 steps

1. **Database** - Supabase > SQL Editor: run `supabase/schema.sql` once on a new project, then `supabase/migrations/20261217_phase3_realtime.sql`
   (turns on Realtime for `incoming_call_events`, used by the laptop's live incoming-call pop-up).
2. **Deploy website/API** - push this repo; Vercel redeploys. CRM sign-in is now `/portal`.
3. **Create your signing key (one time) and build the APK** - release builds now REQUIRE your own key. A debug-signed APK is what
   Play Protect and banking/UPI apps treat as untrusted.
   ```
   keytool -genkeypair -v -storetype PKCS12 -keystore calllead-release.jks -alias calllead -keyalg RSA -keysize 2048 -validity 10000
   base64 -w0 calllead-release.jks      # macOS: base64 -i calllead-release.jks
   ```
   GitHub > Settings > Secrets and variables > Actions:
   - Secrets: `ANDROID_KEYSTORE_BASE64` (output above), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`calllead`), `ANDROID_KEY_PASSWORD`
   - Variable: `CRM_BASE_URL` = `https://calllead.in` (must be https; use the old Vercel address only while testing before the domain is live)

   Then Actions > "Build Android APK" > Run workflow. The build fails if the key is missing, if the APK ends up debug-signed, or if a
   risky permission (overlay, accessibility, install-packages, all-packages) is present. R8 shrinking is on and `debuggable` is off.
   **Back up the `.jks` file and passwords and keep the same key forever** - phones refuse updates signed with a different key.
   Never commit the `.jks` (it is in `.gitignore`).
   For a throw-away test build without a key: run the workflow with "allow_debug_signing" ticked (not published to the website).
4. **Publish for download** - copy the APK to `public/downloads/calllead.apk`, set Vercel env `NEXT_PUBLIC_ANDROID_APK_READY=true`, redeploy.
5. **Website details** - company name, email, phone and address come from the company details saved by the Super Admin (no env vars); edit prices in `app/(site)/pricing/page.js`. Have a lawyer review privacy/terms pages.
6. **New domain later (config only, no code changes)** - Vercel > Domains, set `NEXT_PUBLIC_APP_URL=https://yourdomain.com`
   (`NEXT_PUBLIC_SITE_URL` still works), change GitHub variable `CRM_BASE_URL`, re-run the Android build. The address is read from one
   place per side: `lib/siteConfig.js` (web) and `defaultApiBaseUrl` / `-PapiBaseUrl` in `android-app/app/build.gradle.kts` (Android,
   exposed as `BuildConfig.API_BASE_URL`). All traffic is HTTPS only (cleartext disabled in the manifest and network security config).

## What the app does
- **Call log sync** - calls with numbers that exist in your CRM (and that the agent may see) are added to the lead's call history,
  marked **Android App**, with direction (Inbound / Outbound) and outcome (Outgoing Connected, Outgoing Not Connected,
  Incoming Connected, Incoming Missed). Numbers that are not CRM leads are ignored and never stored. In the portal these calls carry badges (**Android App**, Incoming / Outgoing, Connected / Missed) in Prospect History, Pending Calls history and the Call Logs report.
- **Live incoming-call pop-up** - when a CRM customer rings the agent's phone, a card appears on the agent's laptop
  (customer, campaign, phone - masked when the campaign hides numbers) with **Open Lead Workspace**. It disappears when the call ends,
  is missed or is dismissed.
- **Laptop-to-mobile handoff** - Call, SMS, WhatsApp and Email on the laptop can send an alert to the agent's own phone
  (`POST /api/device-actions`) to finish the action there. WhatsApp and Email can also continue on the laptop.
  Tapping **Call now** on the phone opens the phone's dialer with the number filled in (no permission needed); the call is still
  tracked so its result syncs back. Alerts arrive while the app is open; a locked phone or closed app needs push notifications (not built yet).
- **Stays signed in while you work on the laptop** - the phone's 15-minute inactivity timer counts activity on the laptop session too.
  Opening the app again on the same phone resumes its session instead of signing it out.
- **No recordings** - the app never records audio and never asks for a recordings folder. The setup screen appears once and only asks
  for calling, call log and call state.
- **Two sessions at once** - an agent can stay signed in on one laptop and one phone together. A second laptop login signs out the
  first laptop; a second phone login signs out the first phone. The header shows **Mobile Online** while the phone is active.

## How call sync works
1. The agent signs in to the CRM inside the app. The app links this phone to that user (`/api/mobile/device`) and keeps a private,
   revocable **device token** encrypted in the Android Keystore.
2. When a call ends the phone tells the app (READ_PHONE_STATE) and a background WorkManager job reads the call log entry and sends it to
   `/api/mobile/call-sync`. The server ignores numbers that are not visible CRM leads.
3. If the phone is offline or something fails, the job retries by itself and again every 30 minutes. Nothing is lost.
4. Duplicates are prevented per agent and Android call id; a re-sync never overwrites a disposition the agent already set.
Agents see their own calls; supervisors / team leaders see their reporting team; admins see the whole company.

## Real-world limits (important)
- **Google Play**: READ_CALL_LOG is a restricted permission - Play only approves it for specific uses so a CRM app may be rejected.
  Distribute by website APK, or apply via Play Console's permissions declaration.
- The app can show or send an alert only while the phone has internet and the app is allowed to run in the background.
- Laws on calling and messaging differ by country; your customers must follow them.

## iPhone
Apple does not allow any app to read the call log (no permission exists for it, even on the App Store).
iPhone users use the CRM in Safari/"Add to Home Screen" (manifest is included). A native iOS app would only be a wrapper
(and the App Store may reject thin web wrappers).
