# Android app - setup in 6 steps

1. **Database** - Supabase > SQL Editor: run `supabase/mobile_call_sync.sql` (creates `device_calls` + private bucket `call-recordings`).
2. **Deploy website/API** - push this repo; Vercel redeploys. CRM sign-in is now `/portal`.
3. **Create your signing key (one time) and build the APK** - release builds now REQUIRE your own key. A debug-signed APK is what
   Play Protect and banking/UPI apps treat as untrusted.
   ```
   keytool -genkeypair -v -storetype PKCS12 -keystore s2c-release.jks -alias s2c -keyalg RSA -keysize 2048 -validity 10000
   base64 -w0 s2c-release.jks      # macOS: base64 -i s2c-release.jks
   ```
   GitHub > Settings > Secrets and variables > Actions:
   - Secrets: `ANDROID_KEYSTORE_BASE64` (output above), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`s2c`), `ANDROID_KEY_PASSWORD`
   - Variable: `CRM_BASE_URL` = `https://s2c-telecalling-crm.vercel.app` (later your domain; must be https)

   Then Actions > "Build Android APK" > Run workflow. The build fails if the key is missing, if the APK ends up debug-signed, or if a
   risky permission (overlay, accessibility, install-packages, all-packages) is present. R8 shrinking is on and `debuggable` is off.
   **Back up the `.jks` file and passwords and keep the same key forever** - phones refuse updates signed with a different key.
   Never commit the `.jks` (it is in `.gitignore`).
   For a throw-away test build without a key: run the workflow with "allow_debug_signing" ticked (not published to the website).
4. **Publish for download** - copy the APK to `public/downloads/s2c-crm.apk`, set Vercel env `NEXT_PUBLIC_ANDROID_APK_READY=true`, redeploy.
5. **Website details** - set Vercel env `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_WHATSAPP`, `NEXT_PUBLIC_COMPANY_NAME`; edit prices in `app/(site)/pricing/page.js`. Have a lawyer review privacy/terms pages.
6. **New domain later (config only, no code changes)** - Vercel > Domains, set `NEXT_PUBLIC_APP_URL=https://yourdomain.com`
   (`NEXT_PUBLIC_SITE_URL` still works), change GitHub variable `CRM_BASE_URL`, re-run the Android build. The address is read from one
   place per side: `lib/siteConfig.js` (web) and `defaultApiBaseUrl` / `-PapiBaseUrl` in `android-app/app/build.gradle.kts` (Android,
   exposed as `BuildConfig.API_BASE_URL`). All traffic is HTTPS only (cleartext disabled in the manifest and network security config).

## How call sync works
1. Agent signs in to the CRM inside the app. The app links this phone to that user (`/api/mobile/device`) and keeps a private,
   revocable **device token** encrypted in the Android Keystore. The website login is never copied or refreshed by the app.
2. Agent taps Call in the CRM -> the app places the call and remembers it.
3. When any call ends the phone tells the app (READ_PHONE_STATE) and a **background WorkManager job** starts ~20 s later: it finds the call
   in the call log, finds the recording file the phone's dialer saved (only inside the folder the agent picked in setup), uploads it
   straight to private storage and tells the server (`/api/mobile/call-sync`).
4. If the phone is offline or something fails, the job retries by itself (30 s, 1 min, 2 min ...) and again every 30 minutes. Nothing is lost.
5. The server links the recording to the lead (by the saved call log, or by the phone number when only one lead has it).
Only calls placed from the app are read; the rest of the phone's call history is never uploaded.
Agents see their own recordings; supervisors / team leaders see their reporting team; admins see the whole company.

### Recordings sync screen (in the app)
Long-press the app icon > "Recordings sync" (or Setup > Open Recordings sync). Shows every call with its status
(Synced / Waiting / Failed / Not found / Storage full), a Retry button per call, "Retry all", and "Sync now".

### Database
Run `supabase/mobile_recordings_v2.sql` (Drop B) and `supabase/mobile_devices.sql` (Drop C) in the Supabase SQL Editor.

## Real-world limits (important)
- Android blocks apps from recording call audio (Android 10+); apps that try need Accessibility access, which banking/UPI apps treat as
  malware. This app never records. It uploads the recording **the phone's own Phone app** made, so **Auto call recording must be ON in the
  phone's Phone app** (Phone > Settings > Call recording > All calls). Phones/regions without a built-in recorder cannot produce recordings.
- Setup requires the agent to **choose the recordings folder once** (Android folder picker). The app can read only that folder.
- A recording is matched to a call by time (around the call's end) and by the number in the file name when the phone includes it.
- **Google Play**: READ_CALL_LOG is a restricted permission - Play only approves it for specific uses so a CRM app may be rejected.
  Distribute by website APK, or apply via Play Console's permissions declaration.
- Recording/consent laws vary by country; your customers must follow them.
- Playback in the CRM: `GET /api/mobile/call-sync?lead_id=...` returns `recording_url` (the lead screen already shows it).

## iPhone
Apple does not allow any app to read the call log or access call recordings (no permission exists for it, even on the App Store).
iPhone users use the CRM in Safari/"Add to Home Screen" (manifest is included). For recorded calls on iPhone the real options are
cloud telephony (calls routed through Exotel/Twilio/Knowlarity etc. which record server-side - your `/api/calls/webhook` already accepts that),
or in-app VoIP calling. A native iOS app would only be a wrapper (and the App Store may reject thin web wrappers).
