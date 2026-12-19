import { betterAuth } from "better-auth";
import type { Env } from "./env";

/** Sign-in with Google. Sessions live in D1; the cookie is first-party on the Squished domain. */
export function createAuth(env: Env) {
  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    trustedOrigins: [env.BETTER_AUTH_URL],
    socialProviders: {
      google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: "select_account" },
    },
    session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
    telemetry: { enabled: false },
  });
}

export async function sessionUser(env: Env, headers: Headers) {
  const session = await createAuth(env).api.getSession({ headers });
  return session?.user ?? null;
}
