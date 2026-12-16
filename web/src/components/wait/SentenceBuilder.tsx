"use client";
// "Alert me when …": one of the real example items, or any item of a site's declared feed.
// The example path shows what is true now from the provider's own feed, then starts the wait.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import WatchComposer from "@/components/app/WatchComposer";
import { importSite, reasonSentence } from "@/components/app/importSite";
import { apiJson, loadBridgeClient, type Capability } from "@/components/app/reuse";
import { ensureWorkspace } from "@/lib/app/ensure.js";
import { captureCapabilities } from "@/lib/agentic/capture.js";
import { previewFeed, type WatchDecl } from "@/lib/agentic/watch-preview.js";
import { evaluate } from "@/lib/agentic/watch-act.js";
import { pushState, subscribe } from "@/lib/agentic/push-client.js";
import { countStep, itemName, stage, watchBlock, type WaitExample } from "@/lib/app/wait.js";
import { Button } from "@/components/ui/Button";
import Skeleton from "@/components/app/Skeleton";
import type { Watch } from "@/components/app/watch";

type Ask = (origin: string, purpose: string) => Promise<boolean>;
type Review = Parameters<typeof importSite>[1]["review"];
export const NOTHING_SENT = "Nothing was sent to the site, so there is nothing to wait on yet.";
export const NOT_SHARING = "This site isn't sharing data W3GENT can wait on right now.";
const PURPOSE = "read its public data and agent files, to set up this wait";
const EVERY: Record<number, string> = { 60: "every minute", 300: "every 5 minutes", 900: "every 15 minutes", 3600: "every hour" };
type Ready = { cap: Capability | null; item: string; value: number; existing?: string; pollSeconds: number };
const usable = (c: Capability) => Boolean(c.watch) && c.effect === "read" && c.basis === "declared";

// Import the site and save what it shares, unless this browser's workspace already has it.
export async function prepareSite(origin: string, ask: Ask, review: Review): Promise<Capability | { problem: string }> {
  try {
    await ensureWorkspace();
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
    return ((saved.data?.capabilities as Capability[]) ?? []).find(usable) ?? { problem: NOT_SHARING };
  } catch {
    return { problem: reasonSentence("backend_unavailable") };
  }
}

// The same wait already running in this browser is reopened rather than doubled.
async function runningWait(provider: string, item: string): Promise<string | null> {
  await ensureWorkspace();
  const mine = await apiJson("/api/watches");
  for (const w of ((mine.data?.watches as Watch[]) ?? []).filter((w) => w.status === "active" && w.provider.origin === provider && w.itemValue === item)) {
    const d = await apiJson(`/api/watches/${w.id}`);
    if (d.ok && stage((d.data?.events as never[]) ?? []) === "waiting") return w.id;
  }
  return null;
}

const condition = (x: WaitExample) => (x.field === "stock" ? "back in stock" : `a slot ${x.value} days away or sooner`);
const unit = (x: WaitExample) => (x.field === "stock" ? "in stock" : "days to the next free slot");

export default function SentenceBuilder({ example, site, ask, review, onStarted }: { example: WaitExample | null; site: string; ask: Ask; review: Review; onStarted: (id: string) => void }) {
  const [ready, setReady] = useState<Ready | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [push, setPush] = useState("unsupported");
  const [alertMe, setAlertMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const started = useRef("");
  const sending = useRef(false);
  // W3GENT's own records of the site (import, actions), made while the person reads the card.
  const setup = useRef<Promise<Capability | { problem: string }> | null>(null);

  useEffect(() => {
    const key = `${site}|${example?.id ?? ""}|${attempt}`;
    if (started.current === key) return;
    started.current = key;
    setProblem(null);
    setReady(null);
    setup.current = null;
    void (async () => {
      if (attempt === 0) void ensureWorkspace().then(() => countStep("pick"));
      void pushState(window).then(setPush).catch(() => null);
      // One consent card, before anything contacts the site.
      if (!(await ask(site, PURPOSE))) return setProblem(NOTHING_SENT);
      setup.current = prepareSite(site, ask, review);
      if (!example) {
        const cap = await setup.current;
        return "problem" in cap ? setProblem(cap.problem) : setReady({ cap, item: "", value: 0, pollSeconds: 60 });
      }
      // The card needs only the provider's public files: shown while the setup carries on.
      const running = runningWait(example.provider, example.item ?? "").catch(() => null);
      const declaration = await fetch(site + "/.well-known/w3gent.json", { credentials: "omit", cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      const watch = watchBlock(declaration, site, example.field);
      if (!watch) return setProblem(NOT_SHARING);
      const feed = await previewFeed(watch as unknown as WatchDecl, { ask });
      if (!feed.ok) return setProblem(feed.reason === "consent_denied" ? NOTHING_SENT : "Couldn't read the site's data just now.");
      const item = example.item ? feed.items.find((i) => i.key === example.item) : null;
      const existing = (await running) ?? undefined;
      if (!item) return setProblem("That item isn't in the site's data any more.");
      setReady({ cap: null, item: item.key, value: Number(item.values[example.field]), existing, pollSeconds: Number((watch as { min_poll_interval_seconds?: number }).min_poll_interval_seconds || 60) });
    })().catch(() => setProblem(reasonSentence("backend_unavailable")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, example?.id, attempt]);

  async function start(x: WaitExample) {
    if (!ready || sending.current) return;
    if (ready.existing) return onStarted(ready.existing);
    sending.current = true;
    setBusy(true);
    setProblem(null);
    // From the click, so the notification prompt comes from the person's gesture.
    // Asked from this click, but the wait doesn't hang on the answer (Firefox keeps an ignored prompt pending).
    if (push === "off" && alertMe) void subscribe({ win: window }).catch(() => null);
    const cap = await (setup.current ?? prepareSite(x.provider, ask, review));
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
    onStarted((r.data!.watch as Watch).id);
  }

  if (problem) {
    return (
      <div role="alert" className="u-pn u-pad space-y-3 border-warn/30 text-sm">
        <p>{problem}</p>
        <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </Button>
      </div>
    );
  }
  if (!ready) {
    return (
      <div role="status" aria-label="Reading the site" className="u-pn u-pad">
        <Skeleton shape="lines" count={3} />
      </div>
    );
  }
  if (ready.cap && !example) return <WatchComposer cap={ready.cap} ask={ask} onActivated={(w) => onStarted(w.id)} />;
  if (!example) return null;

  const now = ready.value;
  const already = evaluate({ op: example.op, value: example.value }, now);
  const slotFree = already && example.id === "slot";
  return (
    <div className="u-pn space-y-4 p-5" data-testid="sentence">
      <p className="text-xs text-faint">Alert me when</p>
      <p className="text-[16px] leading-8">
        <b className="font-semibold">{itemName(ready.item)}</b> at {example.who} is {condition(example)}
      </p>
      <div data-testid="wait-now" className="flex items-baseline gap-2 text-[13.5px]">
        <span className="text-faint">Now</span>
        <span className="u-num text-[22px] font-semibold">{now}</span>
        <span className="text-dim">{unit(example)}</span>
      </div>
      {slotFree ? (
        <div data-testid="wait-already" className="space-y-3 border-t border-line pt-4 text-sm">
          <p>
            <b>A slot is free now.</b> There is nothing to wait for.
          </p>
          <div className="flex flex-wrap gap-2">
            <a href={example.provider} target="_blank" rel="noopener" className="u-b" data-v="primary">
              Book on {example.who}
            </a>
            <Link href="/app/waits/new" className="u-b">
              Wait for something else
            </Link>
          </div>
        </div>
      ) : already ? (
        <p data-testid="wait-already" className="rounded-lg border border-warn/25 bg-warn/[0.07] p-3 text-sm">
          <b>It&apos;s available now.</b>{" "}
          <a href={example.provider} target="_blank" rel="noopener" className="underline underline-offset-4">
            Open {example.who}
          </a>
          , or wait for the next time it becomes available.
        </p>
      ) : null}
      {slotFree ? null : (
        <>
          <dl className="border-t border-line pt-3 text-[13px]">
            <div className="flex justify-between gap-4 py-1">
              <dt className="text-faint">How often</dt>
              <dd>{EVERY[ready.pollSeconds] ?? "regularly"}, even with this tab closed</dd>
            </div>
            <div className="flex justify-between gap-4 py-1">
              <dt className="text-faint">Then</dt>
              <dd>you confirm on {example.who}. Nothing is reserved for you</dd>
            </div>
          </dl>
          {push === "off" ? (
            <label className="flex items-center gap-2.5 text-sm">
              <input type="checkbox" checked={alertMe} onChange={(e) => setAlertMe(e.target.checked)} /> Also alert me in this browser
            </label>
          ) : null}
          {push === "denied" ? <p className="text-sm text-dim">Notifications are blocked here. That&apos;s fine: the alert will be in your Inbox.</p> : null}
          <div className="flex items-center gap-3 border-t border-line pt-4">
            <span className="text-xs text-faint">W3GENT asks before contacting the site</span>
            <Button variant="primary" className="ml-auto" disabled={busy} onClick={() => void start(example)}>
              {busy ? "Setting up…" : ready.existing ? "Continue waiting" : already ? "Wait for the next time" : "Start waiting"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
