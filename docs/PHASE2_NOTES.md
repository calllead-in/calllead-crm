# Phase 2 notes

**Migration:** run `supabase/migrations/20270101_01_idempotency.sql` in the SQL Editor.

**Idempotency:** `POST /api/leads`, `/api/calls` and `/api/campaigns/:id/ingest` accept an optional `Idempotency-Key` header. Successful responses are replayed for 24 hours. The key is tied to the credential, so a retry after a token refresh is treated as new.

**Calls webhook tenant keys:** `printf %s "<tenant_id in lowercase>" | openssl dgst -sha256 -hmac "$CALLLEAD_WEBHOOK_SECRET"`. Send the hex as the secret (or sign with it). Once every sender uses one, set `CALLS_WEBHOOK_ALLOW_SHARED=false`.

**/api/webhook:** send `tenant_id` (UUID) to scope updates. Without it, a `call_id` found in more than one tenant gets 409.
