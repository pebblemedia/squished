import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Loader2, ShieldCheck, X } from "lucide-react";
import { useAccount } from "@/hooks/use-account";
import { api, authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";

interface ConsentDetails { clientName?: string; redirectHost: string; redirectIsLoopback: boolean; scope: string[] }

/** Approve or cancel a Claude connection. The Worker parked the request at /authorize and sent us its id. */
export default function OAuthConsent() {
  const [params] = useSearchParams();
  const id = params.get("request") ?? "";
  const { user, loading } = useAccount();
  const navigate = useNavigate();
  const [details, setDetails] = useState<ConsentDetails | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setDetails(null); setError("");
    if (!id) { setError("This connection request is missing its ID. Start a new connection in Claude."); return; }
    if (loading) return;
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`, { replace: true });
      return;
    }
    api<ConsentDetails>(`/api/oauth/request/${encodeURIComponent(id)}`)
      .then((d) => { if (active) setDetails(d); })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : "Couldn't load the connection request."); });
    return () => { active = false; };
  }, [id, user, loading, navigate]);

  async function decide(approve: boolean) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { redirectTo } = await api<{ redirectTo: string }>(`/api/oauth/request/${encodeURIComponent(id)}`, { method: "POST", json: { approve } });
      window.location.assign(redirectTo);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Couldn't complete the connection."); setBusy(false); }
  }
  const clientName = details?.clientName || "the requesting app";
  return <div className="min-h-screen"><SiteHeader /><main className="mx-auto max-w-lg px-5 py-12">
    <h1 className="text-2xl font-semibold break-words">{details ? `Connect ${clientName} to Squished` : error ? "Connection unavailable" : "Loading connection…"}</h1>
    {!details && !error && <Loader2 className="mt-6 size-5 animate-spin text-muted-foreground" />}
    {details && <>
      <p className="mt-3 text-sm text-muted-foreground break-words">Signed in as {user?.email}</p>
      <p className="mt-2 break-all text-xs text-muted-foreground">Returns to: {details.redirectHost}</p>
      {details.redirectIsLoopback && <p className="mt-2 flex gap-2 text-xs text-destructive"><AlertTriangle className="size-4 shrink-0" />This returns to an app on your own computer. Only approve if you started this connection.</p>}
      <p className="mt-6 text-sm">This lets {clientName} use Squished as you.</p>
      <ul className="mt-4 space-y-3 text-sm">
        <li className="flex gap-2"><ShieldCheck className="size-4 shrink-0 text-primary" />Read and edit your explicitly saved photo SEO details, including location and coordinates.</li>
      </ul>
      <p className="mt-6 text-sm text-muted-foreground">Original photos stay on your device. Only details you save for Claude are accessible.</p>
    </>}
    {error && <p role="alert" className="mt-5 text-sm text-destructive">{error}</p>}
    {details && <div className="mt-7 flex flex-wrap gap-3">
      <Button disabled={busy} onClick={() => void decide(true)}>{busy ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}Approve connection</Button>
      <Button variant="outline" disabled={busy} onClick={() => void decide(false)}><X className="size-4" />Cancel connection</Button>
    </div>}
    {user && <Button variant="link" className="mt-5 h-auto px-0" disabled={busy} onClick={() => void authClient.signOut().then(({ error }) => { if (error) setError("Couldn't sign out. Please try again."); }, () => setError("Couldn't sign out. Please try again."))}>Use a different account</Button>}
    {!details && error && <Button variant="outline" asChild className="mt-5"><Link to="/">Back to Squished</Link></Button>}
  </main></div>;
}
