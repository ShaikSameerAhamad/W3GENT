"use client";
// Where a <w3gent-watch> button lands: what W3GENT would check, read fresh from the provider, and
// no watch is created until the visitor presses Start.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { parseWatchLink, type WatchLink } from "@/lib/agentic/watch-link.js";
import { pushState, subscribe } from "@/lib/agentic/push-client.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import PublicShell from "@/components/shell/PublicShell";

type Draft = { provider: { name: string; origin: string }; followupAction: string | null; field: string; trueNow: boolean; current: { value: number; sourceTime: string | null }; describe: { title: string } };
type State = { step: "loading" } | { step: "refused"; reason: string } | { step: "draft"; body: WatchLink; draft: Draft; offer: boolean } | { step: "done"; id: string; title: string; existing: boolean; alertsOn: boolean };

const post = async (path: string, body?: unknown) => {
  const r = await fetch("/api/" + path, { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { ok: r.ok, data: await r.json().catch(() => null) };
};
const every = (s: number) => (s === 300 ? "every 5 minutes" : s === 900 ? "every 15 minutes" : "every hour");

export default function WatchFromLink() {
  const [state, setState] = useState<State>({ step: "loading" });
  const [alertMe, setAlertMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const refused = (reason: string) => setState({ step: "refused", reason });
    void (async () => {
      const link = parseWatchLink(location.search);
      if (!link) return refused("This watch link is incomplete or wrong. Ask the site that gave it to you.");
      let ws = await post("workspace/ensure");
      if (ws.data?.pending) ws = await post("workspace/ensure");
      if (ws.data?.pending) return refused("W3GENT needs a first-party cookie to keep your watch. Allow cookies for this site, then reload.");
      if (!ws.ok) return refused(reasonSentence(ws.data?.reason || "backend_unavailable"));
      // A provider may ask for slower checks than the default.
      let body = link;
      let r = await post("watches/external/draft", body);
      for (const cadence of [900, 3600]) {
        if (r.data?.reason !== "cadence_too_short") break;
        body = { ...link, cadence };
        r = await post("watches/external/draft", body);
      }
      if (!r.ok || !r.data?.draft) return refused(reasonSentence(r.data?.reason || "backend_unavailable"));
      const push = await pushState(window).catch(() => "unsupported");
      setState({ step: "draft", body, draft: r.data.draft, offer: push === "off" });
    })().catch(() => refused(reasonSentence("backend_unavailable")));
  }, []);

  const start = async () => {
    if (state.step !== "draft" || busy) return;
    setBusy(true);
    setError(null);
    // From the click, so the notification prompt comes from the visitor's gesture.
    let alertsOn = false;
    if (state.offer && alertMe) alertsOn = (await subscribe({ win: window }).catch(() => ({ ok: false }))).ok === true;
    else if (!state.offer) alertsOn = (await pushState(window).catch(() => "")) === "on";
    const r = await post("watches/external", state.body).catch(() => null);
    setBusy(false);
    if (!r) return setError("We couldn't confirm whether the watch started. Don't retry; open your Watches page to check.");
    if (!r.ok || !r.data?.watch) return setError(reasonSentence(r.data?.reason || "backend_unavailable"));
    setState({ step: "done", id: r.data.watch.id, title: r.data.watch.describe.title, existing: Boolean(r.data.existing), alertsOn });
  };

  return (
    <PublicShell label="Watch with W3GENT">
      {state.step === "loading" ? <p role="status" className="text-sm text-muted">Reading the provider…</p> : null}
      {state.step === "refused" ? <p role="alert" className="text-sm">{state.reason}</p> : null}
      {state.step === "draft" ? (
        <section data-testid="watch-link" className="space-y-3">
          <p className="break-all text-sm">
            A watch on <span className="font-mono font-medium">{new URL(state.draft.provider.origin).host}</span>
          </p>
          <h1 className="text-xl font-semibold tracking-tight">{state.draft.describe.title}</h1>
          <p className="text-xs text-faint">The names above are the site&apos;s own words.</p>
          <p className="text-sm">
            Now: {state.draft.field} is {state.draft.current.value}.
          </p>
          <p className="text-sm text-muted">
            W3GENT&apos;s server checks {state.draft.provider.name}&apos;s public feed {every(state.body.cadence)}, even with every tab closed, and alerts you once when this becomes true. Nothing is reserved.
            {state.draft.followupAction ? ` The alert offers the site's "${state.draft.followupAction}", confirmed in its own window.` : null}
          </p>
          {state.draft.trueNow ? <p className="text-sm text-muted">This is already true now. You&apos;ll be alerted the next time it becomes true after being false.</p> : null}
          {state.offer ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={alertMe} onChange={(e) => setAlertMe(e.target.checked)} /> Also alert me in this browser
            </label>
          ) : null}
          <button type="button" className="ws-btn" disabled={busy} onClick={() => void start()}>
            {busy ? "Starting…" : "Start watch"}
          </button>
          {error ? <p role="alert" className="text-sm text-warn">{error}</p> : null}
        </section>
      ) : null}
      {state.step === "done" ? (
        <section data-testid="watch-link-done" role="status" className="space-y-3">
          <h1 className="text-xl font-semibold tracking-tight">{state.existing ? "You already watch this." : "Watch started"}</h1>
          <p className="text-sm">{state.title}</p>
          <p className="text-sm text-muted">{state.alertsOn ? "You'll get one notification in this browser when it becomes true." : "When it becomes true, the alert shows on your Watches page."}</p>
          <Link href={`/app/watches/${state.id}`} className="text-ember underline underline-offset-4">
            Manage on W3GENT
          </Link>
        </section>
      ) : null}
    </PublicShell>
  );
}
