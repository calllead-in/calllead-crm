# Rollback runbook

## 1. Switch a feature off first (no code change)
Change the variable in Vercel, then redeploy.

| Problem | Change |
|---|---|
| Webhook sender rejected | remove `WEBHOOK_REQUIRE_SIGNATURE` / `CALLS_WEBHOOK_REQUIRE_SIGNATURE`; remove `CALLS_WEBHOOK_ALLOW_SHARED` |
| Redis trouble | remove `UPSTASH_REDIS_REST_URL` and `_TOKEN` (and `KV_REST_API_*`) |
| Report emails not arriving | remove `QSTASH_TOKEN` (they are sent directly again) |
| Trace collector trouble | remove `OTEL_EXPORTER_OTLP_ENDPOINT` / `_TRACES_ENDPOINT` |

## 2. Roll the website back
Vercel > project > production deployment > **Instant Rollback**.

- Hobby can only go back one production deployment; Pro can pick an older one.
- Variables are not rebuilt: the old build keeps the values it had.
- Cron jobs return to that deployment's definitions.
- Automatic production assignment is turned off. After the fix, **promote** the new deployment.

Reference: https://vercel.com/docs/instant-rollback

Then `git revert` the bad commit so `main` matches production. Do not force-push.

## 3. Database
Migrations here only add objects, so older code keeps working. Do not drop `idempotency_keys` during a rollback.
To recover data, use the `db-restore` workflow, into a scratch project first.

## 4. Android
A website rollback does not change installed apps.

## 5. Check after rolling back
`/system-check`, sign in, open a campaign, save one test call, send one test webhook.
