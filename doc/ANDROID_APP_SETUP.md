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
Agent taps Call in the CRM -> app places the call and remembers it -> agent returns to the app -> app finds that call in the
phone call log, finds the recording the phone dialer saved around that time, uploads both (`/api/mobile/call-sync`) ->
server links it to the CRM call record once the agent saves the disposition.
Only calls placed from the app are read; the rest of the phone's call history is never uploaded.

## Real-world limits (important)
- Android blocks apps from recording call audio (Android 10+). The app uploads the recording **the phone's own dialer** made, so
  call recording must be ON in the phone's dialer. Works on Samsung, Xiaomi/Redmi/POCO, Oppo, Realme, Vivo, OnePlus, Pixel (where available) etc.
  Phones/regions without a built-in recorder cannot produce recordings.
- Recording location differs per brand; the app searches the media library and, if needed, a folder the user picks in setup.
- Syncing runs while the app is open (right after the call). Background sync is a possible next step.
- **Google Play**: READ_CALL_LOG is a restricted permission - Play only approves it for specific uses (usually the default dialer) so a
  CRM app will likely be rejected. Distribute by website APK (what you asked for), or apply via Play Console's permissions declaration.
- Recording/consent laws vary by country; your customers must follow them.
- Not yet built: playing the recording inside the CRM screens. The API for it exists: `GET /api/mobile/call-sync?lead_id=...` returns `recording_url`.

## iPhone
Apple does not allow any app to read the call log or access call recordings (no permission exists for it, even on the App Store).
iPhone users use the CRM in Safari/"Add to Home Screen" (manifest is included). For recorded calls on iPhone the real options are
cloud telephony (calls routed through Exotel/Twilio/Knowlarity etc. which record server-side - your `/api/calls/webhook` already accepts that),
or in-app VoIP calling. A native iOS app would only be a wrapper (and the App Store may reject thin web wrappers).
