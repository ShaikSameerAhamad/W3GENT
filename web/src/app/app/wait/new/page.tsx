"use client";
// One confirm screen: what is true now, what W3GENT will do, and one button.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import Progress from "@/components/wait/Progress";
import { EXAMPLES, originOf } from "@/components/wait/WaitDoor";
import WatchComposer from "@/components/app/WatchComposer";
import { useConsent } from "@/components/app/useConsent";
import { useChangeReview } from "@/components/app/ChangeReview";
import { importSite, reasonSentence } from "@/components/app/importSite";
import { apiJson, loadBridgeClient, type Capability } from "@/components/app/reuse";
import { ensureWorkspace } from "@/lib/app/ensure.js";
import { captureCapabilities } from "@/lib/agentic/capture.js";
import { previewFeed, type WatchDecl } from "@/lib/agentic/watch-preview.js";
import { evaluate } from "@/lib/agentic/watch-act.js";
import { pushState, subscribe } from "@/lib/agentic/push-client.js";
import { countStep, itemName, pickDemoItem, stage, watchBlock, type WaitExample } from "@/lib/app/wait.js";
import type { Watch } from "@/components/app/watch";

const NOTHING_SENT = "Nothing was sent to the site, so there is nothing to wait on yet.";
// The example screen needs only the provider's public data; `cap` is filled for your own site.
type Ready = { cap: Capability | null; item: string; value: number; existing?: string; pollSeconds: number };
const PURPOSE = "read its public data and agent files, to set up this wait";
const EVERY: Record<number, string> = { 60: "every minute", 300: "every 5 minutes", 900: "every 15 minutes", 3600: "every hour" };

function Confirm() {
  const router = useRouter();
  const params = useSearchParams();
  const example = EXAMPLES.find((x) => x.id === params.get("pick")) ?? null;
  const site = example ? example.provider : originOf(params.get("site") ?? "");
  const { ask, dialog } = useConsent();
  const { review, dialog: changeDialog } = useChangeReview();
  const [ready, setReady] = useState<Ready | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [push, setPush] = useState<string>("unsupported");
  const [alertMe, setAlertMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const started = useRef(-1);
  const sending = useRef(false);
  // W3GENT's own records of the site (import, actions), made while the person reads the screen.
  const setup = useRef<Promise<Capability | { problem: string }> | null>(null);

  // Import the site and save what it shares, unless this browser's workspace already has it.
  async function prepare(origin: string): Promise<Capability | { problem: string }> {
    await ensureWorkspace();
    const usable = (c: Capability) => c.watch && c.effect === "read" && c.basis === "declared";
    const have = await apiJson("/api/capabilities");
    const known = ((have.data?.capabilities as Capability[]) ?? []).find((c) => usable(c) && c.bridgeUrl.startsWith(origin + "/"));
    if (known) return known;
    const added = await importSite(origin + "/", { ask, source: "url", review }).catch(() => ({ ok: false as const, reason: "unknown" }));
    if (!added.ok) return { problem: added.reason === "consent_denied" ? NOTHING_SENT : reasonSentence(added.reason) };
    const list = await apiJson("/api/sites");
    const full = ((list.data?.sites as { id: string; networkUrl: string; origin: string; networkName: string }[]) ?? []).find((s) => s.id === added.site.id);
    if (!full) return { problem: reasonSentence("backend_unavailable") };
    const got = await captureCapabilities(full, { ask, Client: await loadBridgeClient() });
    if (!got.ok) return { problem: reasonSentence(got.reason) };
    const saved = await apiJson(`/api/sites/${full.id}/capabilities`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ bridgeUrl: got.bridgeUrl, providerName: got.providerName, catalog: got.catalog }) });
    return ((saved.data?.capabilities as Capability[]) ?? []).find(usable) ?? { problem: "This site isn't sharing data W3GENT can wait on right now." };
  }
  const prepared = (origin: string) => prepare(origin).catch(() => ({ problem: reasonSentence("backend_unavailable") }));

  // A demo wait already running in this browser is reopened rather than doubled.
  async function runningWait(provider: string, same: (item: string) => boolean): Promise<{ id: string; item: string } | null> {
    await ensureWorkspace();
    const mine = await apiJson("/api/watches");
    for (const w of ((mine.data?.watches as Watch[]) ?? []).filter((w) => w.status === "active" && w.provider.origin === provider && same(w.itemValue))) {
      const d = await apiJson(`/api/watches/${w.id}`);
      if (d.ok && stage((d.data?.events as never[]) ?? []) === "waiting") return { id: w.id, item: w.itemValue };
    }
    return null;
  }

  useEffect(() => {
    if (!site || started.current === attempt) return;
    started.current = attempt;
    setProblem(null);
    setReady(null);
    setup.current = null;
    void (async () => {
      if (attempt === 0) void ensureWorkspace().then(() => countStep("pick"));
      void pushState(window).then(setPush).catch(() => null);
      // One consent card, before anything contacts the site.
      if (!(await ask(site, PURPOSE))) return setProblem(NOTHING_SENT);
      setup.current = prepared(site);
      if (!example) {
        const cap = await setup.current;
        return "problem" in cap ? setProblem(cap.problem) : setReady({ cap, item: "", value: 0, pollSeconds: 60 });
      }

      // The screen needs only the provider's public files: show it while the setup carries on.
      const running = runningWait(example.provider, (key) => (example.demoItem ? /^DEMO-/.test(key) : key === example.item)).catch(() => null);
      const declaration = await fetch(site + "/.well-known/w3gent.json", { credentials: "omit", cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      const watch = watchBlock(declaration, site, example.field);
      if (!watch) return setProblem("This site isn't sharing data W3GENT can wait on right now.");
      const feed = await previewFeed(watch as unknown as WatchDecl, { ask });
      if (!feed.ok) return setProblem(feed.reason === "consent_denied" ? NOTHING_SENT : "Couldn't read the site's data just now.");
      let item = example.item ? feed.items.find((i) => i.key === example.item) : null;
      let existing: string | undefined;
      if (example.demoItem) {
        const mine = await running;
        if (mine) {
          existing = mine.id;
          item = feed.items.find((i) => i.key === mine.item) ?? null;
        }
        item ??= pickDemoItem(feed.items, example.field);
        if (!item) return setProblem("Every demo part is taken just now. Try again in a few minutes, or wait for a repair slot instead.");
      }
      if (!example.demoItem) existing = (await running)?.id;
      if (!item) return setProblem("That item isn't in the site's data any more.");
      setReady({ cap: null, item: item.key, value: Number(item.values[example.field]), existing, pollSeconds: Number((watch as { min_poll_interval_seconds?: number }).min_poll_interval_seconds || 60) });
    })().catch(() => setProblem(reasonSentence("backend_unavailable")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, attempt]);

  async function start(x: WaitExample) {
    if (!ready || sending.current) return;
    if (ready.existing) return router.push(`/app/wait/${ready.existing}`);
    sending.current = true;
    setBusy(true);
    setProblem(null);
    // From the click, so the notification prompt comes from the person's gesture.
    if (push === "off" && alertMe) await subscribe({ win: window }).catch(() => null);
    const cap = await (setup.current ?? prepared(x.provider));
    if ("problem" in cap) {
      setBusy(false);
      sending.current = false;
      return setProblem(cap.problem);
    }
    const decl = cap.watch as unknown as { min_poll_interval_seconds?: number };
    const cadence = [60, 300, 900, 3600].find((c) => c >= Number(decl.min_poll_interval_seconds || 60)) ?? 3600;
    const r = await apiJson("/api/watches", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ capabilityId: cap.id, itemValue: ready.item, field: x.field, op: x.op, value: x.value, cadence }) });
    setBusy(false);
    sending.current = false;
    if (!r.ok) return setProblem(reasonSentence(String(r.data?.reason || "backend_unavailable")));
    void countStep("start");
    router.push(`/app/wait/${(r.data!.watch as Watch).id}`);
  }

  const now = ready && example ? ready.value : 0;
  const already = Boolean(ready && example && evaluate({ op: example.op, value: example.value }, now));
  const cadenceWords = EVERY[ready?.pollSeconds ?? 60] ?? "regularly";

  return (
    <div className="mx-auto max-w-[640px] space-y-5 py-2 desk:py-8">
      {dialog}
      {changeDialog}
      <Link href="/app/wait" className="text-sm text-dim hover:text-ink">
        ‹ Back
      </Link>
      <Progress at={0} />
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">{example ? example.title : "Wait on this site"}</h1>
        <p className="text-sm break-all text-dim">{site ? new URL(site).host : "No site chosen"}{example?.demoItem ? " · demo" : ""}</p>
      </header>

      {!site ? <p className="text-sm">Go back and pick something to wait for.</p> : null}
      {problem ? (
        <div role="alert" className="space-y-3 rounded-2xl border border-warn/25 bg-warn/[0.07] p-4 text-sm leading-relaxed">
          <p className="text-ink">{problem}</p>
          <button type="button" className="ws-ghost" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : null}
      {site && !ready && !problem ? (
        <p role="status" className="ws-panel p-5 text-sm text-dim">
          Reading the site…
        </p>
      ) : null}

      {ready?.cap && !example ? <WatchComposer cap={ready.cap} ask={ask} onActivated={(w) => router.push(`/app/wait/${w.id}`)} /> : null}

      {ready && example ? (
        <>
          <section data-testid="wait-now" className="ws-panel p-5">
            <p className="text-[12.5px] text-faint">{example.demoItem ? itemName(ready.item) + " · now" : "Now"}</p>
            <p className="text-[52px] leading-none font-semibold tracking-[-0.04em] text-ink">{now}</p>
            <p className="mt-1 text-[12.5px] text-faint">{example.field === "stock" ? "in stock" : "days to the next free slot"}</p>
          </section>
          <dl className="ws-panel divide-y divide-line px-5 py-1 text-sm [&_dd]:text-left tab:[&_dd]:text-right [&>div]:flex-col [&>div]:gap-0.5 tab:[&>div]:flex-row tab:[&>div]:gap-4">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-faint">Tell me when</dt>
              <dd className="text-right">{example.field === "stock" ? "it is back in stock" : "a slot is 2 days away or sooner"}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-faint">How often</dt>
              <dd className="text-right">{cadenceWords}, even with this tab closed</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-faint">Then</dt>
              <dd className="text-right">you confirm on {example.who}. Nothing is reserved for you</dd>
            </div>
          </dl>
          {already && example.id === "slot" ? (
            <div data-testid="wait-already" className="space-y-3">
              <p className="text-sm">
                <b>A slot is free now.</b> There is nothing to wait for.
              </p>
              <a href={example.provider} target="_blank" rel="noopener" className="ws-btn w-full py-3.5 text-[15px]">
                Book on {example.who}
              </a>
              <Link href="/app/wait" className="ws-ghost w-full py-3">
                Wait for something else
              </Link>
            </div>
          ) : null}
          {already && example.id !== "slot" ? (
            <p data-testid="wait-already" className="rounded-2xl border border-warn/25 bg-warn/[0.07] p-4 text-sm">
              <b>It&apos;s available now.</b>{" "}
              <a href={example.provider} target="_blank" rel="noopener" className="text-ember underline underline-offset-4">
                Open {example.who}
              </a>
              , or wait for the next time it becomes available.
            </p>
          ) : null}
          {push === "off" && !(already && example.id === "slot") ? (
            <label className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" checked={alertMe} onChange={(e) => setAlertMe(e.target.checked)} /> Also alert me in this browser
            </label>
          ) : null}
          {push === "denied" && !(already && example.id === "slot") ? <p className="text-sm text-dim">Notifications are blocked here. That&apos;s fine: the alert will be in your Inbox.</p> : null}
          {already && example.id === "slot" ? null : (
            <button type="button" disabled={busy} className="ws-btn w-full py-3.5 text-[15px]" onClick={() => void start(example)}>
              {busy ? "Setting up…" : ready.existing ? "Continue waiting" : already ? "Wait for the next time" : "Start waiting"}
            </button>
          )}
        </>
      ) : null}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Confirm />
    </Suspense>
  );
}
