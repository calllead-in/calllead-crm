# Phase 5 - Testing and Play Store checklist

Nothing below has been run for you yet. Tick each box on a real phone and laptop before you publish.

## A. One-time setup
- [ ] `supabase/schema.sql` and `supabase/migrations/20261217_phase3_realtime.sql` run on the production database.
- [ ] Website deployed on Vercel and the latest build is green.
- [ ] Android APK built from the latest code (new version number) with your release key, installed over the old one.

## B. Sign-in and sessions
- [ ] Sign in on the laptop and on the phone (inside the CallLead app) with the same agent. Both stay signed in.
- [ ] Laptop header shows **Mobile Online** within about a minute of opening the app.
- [ ] Log out on the phone: the laptop stays signed in. Log out on the laptop: the phone stays signed in.
- [ ] Open WhatsApp from an alert and come back: the phone is NOT logged out.
- [ ] Work on the laptop for 20+ minutes without touching the phone: the phone is still signed in and still gets alerts.
- [ ] Leave both devices idle for 15+ minutes: both sign out. Signing in again works.
- [ ] A second phone logging in as the same agent signs out the first phone (and only the phone).

## C. Laptop to phone
- [ ] Call from Prospects, Dialer and Pending Calls: alert card on the phone, **Call now** opens the dialer with the number.
- [ ] SMS, WhatsApp and Email: card on the phone, tap opens the right app with the message filled in.
- [ ] Campaign with hidden phone numbers: laptop never shows the number, phone still dials it.
- [ ] Phone offline: buttons behave as before on the laptop.
- [ ] An alert older than 2 minutes is dropped (expected).

## D. Phone to laptop
- [ ] A CRM customer rings the phone: pop-up on the laptop, closes when the call is answered, ends or is missed.
- [ ] A number that is not a CRM lead: nothing appears and nothing is stored.
- [ ] After a call, the call history on the laptop updates by itself within a few minutes (outgoing, incoming, missed).
- [ ] History rows and the Call Logs report show the badges: Android App, Incoming or Outgoing, Connected / Missed.
- [ ] Open the app with no internet, make a call, come back online: the call syncs later (Call sync screen shows it).

## E. Permissions and install
- [ ] First launch asks for the three permissions once. Closing and reopening the app does not ask again.
- [ ] Denying a permission does not crash the app; the Setup screen explains what to turn on.
- [ ] Phones to try: one Samsung, one Xiaomi/Redmi or Vivo/Oppo (aggressive battery savers), one Pixel or Motorola. Set the app to
      "Unrestricted" battery use so syncing keeps running.
- [ ] Android 10, 12 and 14 or newer.

## F. Security
- [ ] An agent only sees their own calls; a supervisor sees their team; an admin sees the company (try each role).
- [ ] A user from company A can never see company B's leads, alerts or calls.
- [ ] Revoking a phone (mobile_devices.revoked_at) stops its sync.

## G. Play Store
- [ ] READ_CALL_LOG and READ_PHONE_STATE are restricted permissions. In Play Console complete the **Permissions Declaration Form** and
      explain that the app is a CRM dialer that logs calls with the user's own CRM customers. Expect a review; approval is not guaranteed.
      If Play refuses, keep distributing the APK from your website.
- [ ] Privacy policy page is live (`/privacy`) and says: call log numbers and durations of CRM customers are uploaded, nothing else is
      read, audio is never recorded. Add the same link in Play Console.
- [ ] Data safety form: collects call logs and phone numbers, encrypted in transit, deletable on request.
- [ ] Release signing key backed up. Same key for every update.
- [ ] Target SDK meets the current Play requirement (check `android-app/app/build.gradle.kts`).
- [ ] Test with an internal testing track before production.

## H. Not built yet
- Push notifications (Firebase) so alerts reach a locked phone or a closed app. Needs a Firebase project, `google-services.json` and a
  server key; the session table already has an `fcm_token` column.
