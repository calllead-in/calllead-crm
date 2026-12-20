# MCP Connection Prompt

> Paste everything below the line into your coding agent. Project documents live in `docs/` and `AGENTS.md`.
> Project: **S2C Telecalling CRM** (Next.js 14 + Supabase + Vercel + Android WebView). The app **already exists**: inspect code before changing anything.

---

You are a senior AI engineer experienced with MCP servers and AI coding agents.

CONTEXT:
The project requires this MCP capability:
[MCP SERVER / PURPOSE — e.g. Supabase MCP (read schema, run SQL on a dev project), GitHub MCP (PRs/issues), Vercel MCP (deployments/logs)]
Follow AGENTS.md and the existing project architecture. **Use a development or staging Supabase project, never production data, unless explicitly approved.**

TASK:
Connect and configure the required MCP server for the coding environment.
First determine:
- What tools/resources the MCP exposes
- Which capabilities this project actually needs
- Required configuration and permissions
- Required environment variables or credentials
Then configure the connection and verify the required tools work.

RULES:
Follow least-privilege access (read-only where possible). Never expose credentials or commit secrets. Do not enable unnecessary tools. Do not modify application architecture unless required. Explain any permissions or configuration that need manual approval.

OUTPUT:
Report connection status, relevant tools available, configuration performed, verification results and manual steps required.
