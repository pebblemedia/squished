# Squished

Compress and convert images, audio, video and PDFs in the browser. Files never leave the device.

**Live:** https://squished.app

## How it runs

One Cloudflare Worker (`wrangler.jsonc`):

- **Static site**: `npm run build` pre-renders every page into `dist/`, served as Worker static assets.
- **Sign-in**: Google, via [Better Auth](https://better-auth.com) at `/api/auth/*`. Users and sessions live in D1.
- **Account data**: saved recipes, business profiles and photo SEO details in D1 (`/api/sync`, `/api/photo-seo`).
- **Claude connector**: an MCP server at `/mcp`, protected by OAuth (`/authorize`, `/token`, `/register`) from `@cloudflare/workers-oauth-provider`. It only reads and edits saved photo SEO details.

Code: `src/` is the site, `worker/` is the server, `migrations/` is the D1 schema.

## Develop

```sh
npm install
npx wrangler d1 migrations apply squished --local
cp .dev.vars.example .dev.vars   # fill in Google keys to test sign-in
npm run build && npx wrangler dev # full app on http://localhost:8787
npm run dev                       # fast UI work on :8080 (API calls proxy to :8787)
```

## Deploy

`npm run deploy` builds, applies new D1 migrations and deploys. Secrets (set once with `npx wrangler secret put NAME`):
`BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
