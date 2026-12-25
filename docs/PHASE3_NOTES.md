# Phase 3 notes

**Redis (optional):** set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or the `KV_REST_API_*` pair) and redeploy. It is used for rate limits, webhook replay checks and chat FAQs. Without it, behaviour is as before.

**Pagination:** already available, opt in per request: `/api/leads?paged=1&page=1&page_size=50`, `/api/calls?limit=100&offset=0`. Defaults are unchanged.

**Pooling:** the app reaches Supabase over HTTP, so there is no connection string or pool to configure.
