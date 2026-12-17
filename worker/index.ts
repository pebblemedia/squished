import OAuthProvider, { type AuthRequest } from "@cloudflare/workers-oauth-provider";
import { Hono } from "hono";
import { createAuth, sessionUser } from "./auth";
import { deleteSynced, getPhotoSeo, insertPhotoSeo, listPhotoSeo, listSynced, SYNC_TABLES, updatePhotoSeoRow, upsertSynced, type SyncCollection } from "./data";
import type { Env, GrantProps } from "./env";
import { mcpHandler } from "./mcp";

type Vars = { userId: string };
const app = new Hono<{ Bindings: Env; Variables: Vars }>();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (message: string, status: 400 | 401 | 403 | 404 | 409 = 400) => Response.json({ error: message }, { status });

// Sign-in (Better Auth).
app.on(["GET", "POST"], "/api/auth/*", (c) => createAuth(c.env).handler(c.req.raw));

// Everything else under /api needs a signed-in user and, for writes, a same-origin request.
app.use("/api/*", async (c, next) => {
  if (c.req.method !== "GET") {
    const origin = c.req.header("Origin");
    if (origin && origin !== new URL(c.env.BETTER_AUTH_URL).origin) return bad("Cross-site request refused.", 403);
  }
  const user = await sessionUser(c.env, c.req.raw.headers);
  if (!user) return bad("Sign in first.", 401);
  c.set("userId", user.id);
  await next();
});

// Saved photo SEO details (shared with the Claude connector).
app.get("/api/photo-seo", async (c) => c.json(await listPhotoSeo(c.env.DB, c.get("userId"))));
app.get("/api/photo-seo/:id", async (c) => {
  const row = await getPhotoSeo(c.env.DB, c.get("userId"), c.req.param("id"));
  return row ? c.json(row) : bad("Not found.", 404);
});
app.post("/api/photo-seo", async (c) => {
  const b = await c.req.json<{ id?: string; original_name?: string; custom_name?: string | null; metadata?: unknown }>();
  if (!b.id || !UUID.test(b.id) || typeof b.original_name !== "string") return bad("Invalid record.");
  try {
    const row = await insertPhotoSeo(c.env.DB, c.get("userId"), { id: b.id, originalName: b.original_name, customName: b.custom_name ?? null, metadata: b.metadata ?? {} });
    return row ? c.json(row) : bad("This record already exists.", 409);
  } catch { return bad("Invalid SEO fields."); }
});
app.patch("/api/photo-seo/:id", async (c) => {
  const b = await c.req.json<{ revision?: number; custom_name?: string | null; metadata?: unknown }>();
  if (!Number.isInteger(b.revision)) return bad("Missing revision.");
  try {
    const row = await updatePhotoSeoRow(c.env.DB, c.get("userId"), c.req.param("id"), b.revision!, { customName: b.custom_name ?? null, metadata: b.metadata ?? {} });
    return row ? c.json(row) : bad("These details changed. Load the latest version before saving.", 409);
  } catch { return bad("Invalid SEO fields."); }
});

// Recipes and business profiles synced across devices.
const collection = (v: string): SyncCollection | null => (v in SYNC_TABLES ? (v as SyncCollection) : null);
app.get("/api/sync", async (c) => {
  const [recipes, businesses] = await Promise.all([listSynced(c.env.DB, c.get("userId"), "recipes"), listSynced(c.env.DB, c.get("userId"), "businesses")]);
  return c.json({ recipes, businesses });
});
app.put("/api/sync/:collection/:id", async (c) => {
  const col = collection(c.req.param("collection"));
  const id = c.req.param("id");
  if (!col || !UUID.test(id)) return bad("Not found.", 404);
  const b = await c.req.json<{ name?: string; data?: unknown }>();
  try { await upsertSynced(c.env.DB, c.get("userId"), col, id, String(b.name ?? ""), b.data); }
  catch (e) { return bad(e instanceof Error ? e.message : "Couldn't save."); }
  return c.json({ ok: true });
});
app.delete("/api/sync/:collection/:id", async (c) => {
  const col = collection(c.req.param("collection"));
  if (!col) return bad("Not found.", 404);
  await deleteSynced(c.env.DB, c.get("userId"), col, c.req.param("id"));
  return c.json({ ok: true });
});

// Claude connector consent. /authorize parks the request and sends the browser to the consent page.
const pendingKey = (id: string) => `consent:${id}`;
app.get("/authorize", async (c) => {
  let req: AuthRequest;
  try { req = await c.env.OAUTH_PROVIDER.parseAuthRequest(c.req.raw); }
  catch { return c.text("This connection request is invalid. Start again from Claude.", 400); }
  const user = await sessionUser(c.env, c.req.raw.headers);
  if (!user) {
    const here = new URL(c.req.url);
    return c.redirect(`/login?next=${encodeURIComponent(here.pathname + here.search)}`);
  }
  const id = crypto.randomUUID();
  await c.env.OAUTH_KV.put(pendingKey(id), JSON.stringify({ req, userId: user.id }), { expirationTtl: 600 });
  return c.redirect(`/oauth/consent?request=${id}`);
});
async function pending(c: { env: Env; get: (k: "userId") => string }, id: string) {
  const raw = await c.env.OAUTH_KV.get(pendingKey(id));
  if (!raw) return null;
  const p = JSON.parse(raw) as { req: AuthRequest; userId: string };
  return p.userId === c.get("userId") ? p : null;
}
app.get("/api/oauth/request/:id", async (c) => {
  const p = await pending(c, c.req.param("id"));
  if (!p) return bad("This connection request expired. Start again from Claude.", 404);
  const d = await c.env.OAUTH_PROVIDER.describeConsent(p.req);
  return c.json(d);
});
app.post("/api/oauth/request/:id", async (c) => {
  const id = c.req.param("id");
  const p = await pending(c, id);
  if (!p) return bad("This connection request expired. Start again from Claude.", 404);
  await c.env.OAUTH_KV.delete(pendingKey(id));
  const { approve } = await c.req.json<{ approve?: boolean }>();
  if (!approve) {
    const to = new URL(p.req.redirectUri);
    to.searchParams.set("error", "access_denied");
    if (p.req.state) to.searchParams.set("state", p.req.state);
    return c.json({ redirectTo: to.href });
  }
  const props: GrantProps = { userId: p.userId };
  const { redirectTo } = await c.env.OAUTH_PROVIDER.completeAuthorization({
    request: p.req, userId: p.userId, metadata: { label: "Claude" }, scope: p.req.scope, props,
  });
  return c.json({ redirectTo });
});

app.all("/api/*", () => bad("Not found.", 404));
// Everything else is the static site.
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

// The OAuth provider serves /token, /register and the .well-known metadata, checks Claude's
// access tokens on /mcp, and hands every other request to the app above.
let provider: OAuthProvider<Env> | undefined;
export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    provider ??= new OAuthProvider<Env>({
      apiRoute: "/mcp",
      apiHandler: mcpHandler as never,
      defaultHandler: { fetch: (req, e, c) => app.fetch(req, e, c) },
      authorizeEndpoint: "/authorize",
      tokenEndpoint: "/token",
      clientRegistrationEndpoint: "/register",
      scopesSupported: ["photo-seo"],
      resourceMetadata: { resource: new URL("/mcp", env.BETTER_AUTH_URL).href, resource_name: "Squished", scopes_supported: ["photo-seo"] },
    });
    return provider.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
