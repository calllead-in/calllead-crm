# Android app - setup in 6 steps

1. **Database** - Supabase > SQL Editor: run `supabase/mobile_call_sync.sql` (creates `device_calls` + private bucket `call-recordings`).
2. **Deploy website/API** - push this repo; Vercel redeploys. CRM sign-in is now `/portal`.
3. **Build the APK (no PC setup needed)** - GitHub > Settings > Variables > add `CRM_BASE_URL` = your Vercel URL
   (e.g. `https://xyz.vercel.app`, later your domain). Then Actions > "Build Android APK" > Run workflow.
   Download the `s2c-crm-apk` artifact. (Or open `android-app/` in Android Studio and press Run.)
   Optional own signing key: add secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
   Keep the same key for every future update, or phones will refuse the update.
4. **Publish for download** - copy the APK to `public/downloads/s2c-crm.apk`, set Vercel env `NEXT_PUBLIC_ANDROID_APK_READY=true`, redeploy.
5. **Website details** - set Vercel env `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_WHATSAPP`, `NEXT_PUBLIC_COMPANY_NAME`; edit prices in `app/(site)/pricing/page.js`. Have a lawyer review privacy/terms pages.
6. **New domain later** - Vercel > Domains, then set `NEXT_PUBLIC_SITE_URL=https://yourdomain.com`, change `CRM_BASE_URL`, rebuild the APK (the app address is baked in).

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
