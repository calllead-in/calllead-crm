# External API / Service Integration Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior integration engineer experienced in building reliable production integrations.

CONTEXT:
Follow API.md, ARCHITECTURE.md, DATABASE.md and AGENTS.md. Existing integrations: Brevo (email), Firebase FCM (push), SmartCall/Simple2Call (call webhooks). Candidates: payment gateway (schema already has `gateway*` columns), SMS/WhatsApp providers.

TASK:
Integrate this external service:
[SERVICE / API NAME + PURPOSE]

Implement:
- Secure configuration through server-only env vars
- Required API operations
- Request/response handling and validation
- Error handling and timeouts
- Rate-limit handling where relevant
- Retries only where safe (idempotent)
- Webhooks with signature verification if required
- Logging without sensitive data (no tokens, full phone numbers, KYC)
- Tests for success and failure cases

RULES:
Never expose API keys client-side or hardcode secrets. Follow the provider's documented behavior. Make failures graceful and prevent duplicate operations (idempotency keys / dedupe columns). Do not add unrelated functionality. Add new env vars to API.md §9 and `.env.example`.

OUTPUT:
Implement and verify. Report configuration, env vars required, files changed, tests performed and remaining limitations.
