# Architecture rules

- Keep compression, conversion, and original files browser-only; remote agents access only explicitly saved, user-owned SEO records to preserve file privacy.
- The app is one Cloudflare Worker: static site from `dist/`, API and Claude MCP server in `worker/`, data in D1 (`migrations/`). Add a migration file for every schema change.
- D1 has no row-level security: every query in `worker/data.ts` must filter by the signed-in user's id. MCP tools get the user id only from the OAuth grant props, never from tool arguments.
- Share SEO field validation and filename normalization between forms and agent tools; use revision-checked updates to prevent overwriting concurrent edits.
- Preserve validated local return paths through every sign-in method and the public auth callback so external-client consent survives authentication.
- Register browser-local tools only on the file queue screens, keep them separate from remote tools, and emit only static tool names, outcomes, and durations through the shared telemetry helper.