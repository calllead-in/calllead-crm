# Signed webhooks

Off by default. Turn on in Vercel only after the sender can sign, then redeploy.

| Route | Flag | Secret |
|---|---|---|
| `/api/webhook` | `WEBHOOK_REQUIRE_SIGNATURE=true` | `WEBHOOK_SECRET` (or the existing fallbacks) |
| `/api/calls/webhook` | `CALLS_WEBHOOK_REQUIRE_SIGNATURE=true` | `CALLLEAD_WEBHOOK_SECRET` |

Headers:

- `x-timestamp`: Unix time in seconds, within 5 minutes of now
- `x-signature`: `sha256=` + hex HMAC-SHA256 of `<timestamp>.<raw body>`

A repeated signature gets 409. A retry must use a new timestamp and signature.

With a flag on, shared-secret headers alone are rejected on that route.
