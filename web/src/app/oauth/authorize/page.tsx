"use client";
// W3GENT Events: where an MCP client (ChatGPT and others) asks to connect. There are no accounts:
// this browser's workspace approves, and the app gets events access for it only.
import { useEffect, useRef, useState } from "react";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import PublicShell from "@/components/shell/PublicShell";

type Ask = { client_id: string; redirect_uri: string; state: string; code_challenge: string; code_challenge_method: string; scope: string; response_type: string };
type View = { step: "loading" } | { step: "refused"; reason: string } | { step: "ask"; ask: Ask; name: string; host: string } | { step: "going" };

const FIELDS = ["client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "scope", "response_type"] as const;
const post = async (path: string, body?: unknown) => {
  const r = await fetch("/api/" + path, { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { ok: r.ok, data: await r.json().catch(() => null) };
};

export default function Authorize() {
  const [view, setView] = useState<View>({ step: "loading" });
  const [busy, setBusy] = useState(false);
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const refused = (reason: string) => setView({ step: "refused", reason });
    void (async () => {
      const q = new URLSearchParams(location.search);
      const ask = Object.fromEntries(FIELDS.map((k) => [k, q.get(k) ?? ""])) as Ask;
      if (!ask.client_id || !ask.redirect_uri) return refused("This sign-in link is incomplete. Start again from the app that sent you here.");
      let ws = await post("workspace/ensure");
      if (ws.data?.pending) ws = await post("workspace/ensure");
      if (ws.data?.pending) return refused("W3GENT needs a first-party cookie to connect an app. Allow cookies for this site, then reload.");
      if (!ws.ok) return refused(reasonSentence(ws.data?.reason || "backend_unavailable"));
      const r = await fetch(`/api/events/oauth/client?client_id=${encodeURIComponent(ask.client_id)}&redirect_uri=${encodeURIComponent(ask.redirect_uri)}`, { cache: "no-store" });
      const d = await r.json().catch(() => null);
      // An unknown app or redirect is never sent anywhere: we can't trust where it would go.
      if (!r.ok || !d?.name) return refused("W3GENT doesn't know this app or where it wants to go back to. Start again from the app.");
      setView({ step: "ask", ask, name: d.name, host: d.redirectHost });
    })().catch(() => refused(reasonSentence("backend_unavailable")));
  }, []);

  const allow = async () => {
    if (view.step !== "ask" || busy) return;
    setBusy(true);
    const r = await post("events/oauth/approve", view.ask).catch(() => null);
    if (!r?.ok || !r.data?.redirect) {
      setBusy(false);
      return setView({ step: "refused", reason: r?.data?.reason === "invalid_scope" ? "This app asked for more than W3GENT offers. Nothing was connected." : "This app's request isn't one W3GENT accepts. Nothing was connected." });
    }
    setView({ step: "going" });
    location.assign(r.data.redirect);
  };
  const deny = () => {
    if (view.step !== "ask") return;
    const u = new URL(view.ask.redirect_uri);
    u.searchParams.set("error", "access_denied");
    if (view.ask.state) u.searchParams.set("state", view.ask.state);
    setView({ step: "going" });
    location.assign(u.toString());
  };

  return (
    <PublicShell label="Connect an app to W3GENT">
      {view.step === "loading" ? <p role="status" className="text-sm text-muted">Reading the request…</p> : null}
      {view.step === "refused" ? <p role="alert" className="text-sm">{view.reason}</p> : null}
      {view.step === "going" ? <p role="status" className="text-sm text-muted">Going back to the app…</p> : null}
      {view.step === "ask" ? (
        <section data-testid="oauth-ask" className="space-y-3">
          <h1 className="text-xl font-semibold tracking-tight">
            <span data-testid="oauth-client">{view.name}</span> wants to receive W3GENT events for this browser&apos;s workspace.
          </h1>
          <p className="text-xs text-faint">That name is the app&apos;s own. It will go back to {view.host}.</p>
          <p className="text-sm">It can subscribe webhooks and receive site changes. It can&apos;t see your watches, sites or activity.</p>
          <p className="text-sm text-muted">If you clear this browser, this connection stops working. You can disconnect it any time in Settings, Developer access.</p>
          <div className="flex gap-2">
            <button type="button" className="ws-btn" disabled={busy} onClick={() => void allow()}>
              Allow
            </button>
            <button type="button" className="ws-ghost" disabled={busy} onClick={deny}>
              Deny
            </button>
          </div>
        </section>
      ) : null}
    </PublicShell>
  );
}
