# System test guide

Run these after every deployment. Start with the System check page: it tests most things in one click.

## 1. One-click check (settings, database, email, push)
1. Sign in at `/portal` as the super admin.
2. Open `/system-check` and press **Run checks**.
3. Everything should show OK. CHECK means an optional setting is missing (see below). FAIL needs fixing.
   - Database: every table answers, with its row count and speed. A slow table (over about 1000 ms) is worth a look.
   - Email: Brevo account is reachable and your sender address is verified in Brevo. No email is sent by this check.
4. Type your own email and press **Send test email**. It should arrive within a minute (check spam).

What a CHECK or FAIL usually means:
- `CRON_SECRET` not set: the daily licence reminder never runs.
- `FIREBASE_*` not set: Android alerts do not send.
- `WEBHOOK_SECRET` not set: the call webhook refuses requests.
- Sender "not a sender in Brevo": Brevo rejects every email until that address is added and verified in Brevo -> Senders.

## 2. Email in real use
- Signup a new test company with an email you own: the verification email must arrive.
- Super admin -> Billing / licence reminders: send one reminder to a test company with your email.

## 3. Lead API (replace the capitals)
Campaign key = a fingerprint of the campaign id made with `CAMPAIGN_INGEST_SECRET`. Create it on any computer with Node:
`node -e "console.log(require('crypto').createHmac('sha256',process.argv[1]).update(process.argv[2].toLowerCase()).digest('hex'))" YOUR_INGEST_SECRET CAMPAIGN_ID`

Then:
```
curl -X POST "https://YOUR-APP/api/campaigns/CAMPAIGN_ID/ingest" \
  -H "Content-Type: application/json" -H "x-ingest-key: CAMPAIGN_KEY" \
  -d '{"leads":[{"name":"API Test One","phone":"9876500001","source":"api-test"},{"name":"API Test Two","phone":"9876500002","source":"api-test"}]}'
```
Expected: a success answer with the number of leads added, and both leads visible in the campaign. A wrong key must return 401.

## 4. Lead CSV upload (sample file, save as leads_sample.csv)
```
name,phone,email,source
Test Lead One,9876500011,one@example.com,csv-test
Test Lead Two,9876500012,two@example.com,csv-test
Test Lead Three,9876500013,,csv-test
```
Campaign -> Prospects -> upload. Expect 3 added; upload again and expect duplicates to be handled, not doubled.

## 5. Website chat
Save as chat_test.html, replace APP and KEY (key is in Account Setup -> Chat), open it in a browser:
```
<!doctype html><html><body><h1>Chat test</h1>
<script src="https://APP/calllead-chat.js" data-key="KEY" async></script></body></html>
```
- Type: hi, hello, thanks, "kitna price hai", "pay", "demo" -> friendly answers, typing suggestions and related questions.
- Type something unrelated -> example questions appear.
- Talk to an agent with a new 10-digit number -> the lead appears in Website Chat with origin "Website Chat".
- Same number again -> still one lead. Wrong website in "allowed websites" -> chat button disappears.

## 6. Daily licence reminder (careful: it sends REAL reminder emails to companies that are due)
`curl -H "Authorization: Bearer YOUR_CRON_SECRET" https://YOUR-APP/api/cron/license-expiry-reminders`
Without the header it must answer 401.

## 7. Phone and laptop
Use section B and C of `doc/TESTING_AND_PLAY_STORE.md`: sign in on both, call/SMS/WhatsApp alerts from laptop to phone, idle logout.

## 8. After changing a NEXT_PUBLIC_ setting
Those values are baked in when the site is built. Redeploy after changing them, then run the System check again.
