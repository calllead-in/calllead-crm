# Security Policy

## Reporting a vulnerability

Please do not open a public issue. Email the CallLead team at the security contact listed on https://calllead.in
with the steps to reproduce, the page or API route involved, and what you could access. We acknowledge reports
within 3 working days and will tell you when a fix is released.

## How the application protects data

- Every API route verifies the signed-in user on the server and scopes data to that user's company (tenant).
- Secrets (Supabase secret key, Brevo, Firebase, cron and webhook secrets) live only in server environment
  variables. Only the Supabase publishable key reaches the browser.
- Row Level Security is enabled on every database table; browser access is limited to the tables that have policies.
- Security headers and a Content-Security-Policy are set in `next.config.js`; `middleware.js` enforces HTTPS,
  blocks cross-site API calls and oversized requests.
- Rate limits (`lib/rateLimit.js`) protect signup, coupon checks, uploads and the public chat.
- Database error details are logged on the server and never returned to the browser (`lib/apiError.js`).

## For developers

- Never commit `.env*`, keystores, service-account files or keys. If a secret is ever committed, rotate it
  immediately; deleting it from the file does not remove it from Git history.
- New tables: enable RLS in the same migration and add policies only for tables the browser reads directly.
- New API routes: authenticate with `getCallerProfile`, check the role, scope to the caller's tenant, validate
  input lengths and types, and return errors through `safeMsg`.
