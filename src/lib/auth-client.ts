import { createAuthClient } from "better-auth/react";

export interface SessionUser { id: string; email: string; name?: string | null }
type Result<T> = Promise<{ data: T | null; error: { message?: string } | null }>;
/** The parts of the Better Auth client the app uses, typed here because the app's tsconfig is not strict. */
interface AuthClient {
  useSession(): { data: { user: SessionUser } | null; isPending: boolean };
  getSession(): Result<{ user: SessionUser }>;
  signOut(): Result<unknown>;
  signIn: { social(opts: { provider: "google"; callbackURL: string; errorCallbackURL?: string }): Result<unknown> };
}

/** Sign-in runs on the same Worker as the site (/api/auth). */
export const authClient = createAuthClient({ basePath: "/api/auth" }) as unknown as AuthClient;

/** JSON fetch against the Squished API with the session cookie. Throws the server's message on failure. */
export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(path, {
    ...rest,
    credentials: "same-origin",
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error((body as { error?: string } | null)?.error ?? "Request failed."), { status: res.status });
  return body as T;
}
