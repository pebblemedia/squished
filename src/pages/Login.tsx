import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useAccount } from "@/hooks/use-account";
import { oauthReturnPath } from "@/lib/oauth-return-path";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { Seo, canonicalFor } from "@/components/seo/Seo";

/** The Claude connector sends people here with next=/authorize?... ; that path is served by the Worker, so leave the SPA for it. */
const isServerPath = (path: string) => path.startsWith("/authorize");

export default function Login() {
  const [params] = useSearchParams();
  const next = oauthReturnPath(params.get("next"));
  const navigate = useNavigate();
  const { user, loading } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get("error") ? "Couldn't sign in with Google. Please try again." : "");
  useEffect(() => {
    if (loading || !user) return;
    if (isServerPath(next)) window.location.assign(next);
    else navigate(next, { replace: true });
  }, [user, loading, next, navigate]);

  async function google() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: next,
        errorCallbackURL: `/login?error=1&next=${encodeURIComponent(next)}`,
      });
      if (error) throw new Error(error.message ?? "Couldn't sign in. Please try again.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Couldn't sign in. Please try again."); setBusy(false); }
  }
  return <div className="min-h-screen">
    <Seo title="Sign in — Squished" description="Sign in to sync recipes and businesses, and to manage saved photo SEO details and Claude connections." canonical={canonicalFor("/login")} />
    <SiteHeader />
    <main className="mx-auto max-w-sm px-5 py-12">
      <h1 className="text-2xl font-semibold">Sign in to Squished</h1>
      <p className="mt-2 text-sm text-muted-foreground">Your files never leave your device. An account only syncs recipes, businesses and the SEO details you choose to save.</p>
      <div className="mt-6 space-y-3">
        <Button variant="google" className="w-full [&_svg]:size-[18px]" disabled={busy} onClick={() => void google()}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>}
          Continue with Google
        </Button>
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-destructive break-words">{error}</p>}
      <Link className="mt-5 block text-center text-sm text-muted-foreground" to="/">Back to files</Link>
    </main>
  </div>;
}
