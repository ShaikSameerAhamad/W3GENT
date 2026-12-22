"use client";
// One trip across two shops. Each step is the real feature; nothing here is staged.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import PageHeader from "@/components/app/PageHeader";
import { useConsent } from "@/components/app/useConsent";
import { useChangeReview } from "@/components/app/ChangeReview";
import { importSite, reasonSentence } from "@/components/app/importSite";
import { apiJson } from "@/components/app/reuse";
import { useAsk } from "@/components/shell/AskPanel";
import { EXAMPLES } from "@/lib/app/wait.js";
import { ensureWorkspace } from "@/lib/app/ensure.js";
import { previewFeed, type WatchDecl } from "@/lib/agentic/watch-preview.js";
import { watchBlock } from "@/lib/app/wait.js";
import { bookingRequest, bothShopsQuestion, partFacts, slotFacts, visitDate } from "@/lib/app/trip.js";

const SHOP = EXAMPLES.find((x) => x.id === "part")!.provider;
const REPAIR = EXAMPLES.find((x) => x.id === "slot")!.provider;
type Site = { id: string; origin: string; networkName: string };
type Facts = { part: ReturnType<typeof partFacts>; days: unknown };

function Step({ n, title, proves, children }: { n: number; title: string; proves: string; children: React.ReactNode }) {
  return (
    <li data-testid="trip-step" className="ws-panel space-y-3 p-5">
      <div className="flex items-baseline gap-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-sm font-semibold">{n}</span>
        <div>
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          <p className="text-xs text-faint">{proves}</p>
        </div>
      </div>
      <div className="space-y-2 text-sm text-dim">{children}</div>
    </li>
  );
}

// The last step marks the tour done for the Dashboard's Get started list.
const markTourDone = () => {
  try {
    localStorage.setItem("w3g:tourDone", "1");
  } catch {}
};

export default function Trip() {
  const { ask, dialog } = useConsent();
  const { review, dialog: changeDialog } = useChangeReview();
  const agent = useAsk();
  const [sites, setSites] = useState<Site[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ step: number; text: string } | null>(null);
  const [checks, setChecks] = useState<string[] | null>(null);
  const [facts, setFacts] = useState<Facts | null>(null);
  const [date, setDate] = useState("");

  const load = useCallback(async () => {
    const r = await apiJson("/api/sites");
    setSites((r.data?.sites as Site[]) ?? []);
  }, []);
  useEffect(() => {
    setDate(visitDate());
    void ensureWorkspace().then(load).catch(() => null);
  }, [load]);

  const shop = sites.find((s) => s.origin === SHOP);
  const repair = sites.find((s) => s.origin === REPAIR);
  const connected = Boolean(shop && repair);

  async function run(step: number, name: string, work: () => Promise<string | null>) {
    setBusy(name);
    setProblem(null);
    const text = await work().catch(() => reasonSentence("backend_unavailable"));
    if (text) setProblem({ step, text });
    setBusy(null);
  }

  const connect = () =>
    run(1, "connect", async () => {
      await ensureWorkspace();
      for (const origin of [SHOP, REPAIR]) {
        const r = await importSite(origin + "/", { ask, source: "url", review });
        if (!r.ok) return reasonSentence(r.reason);
        await load();
      }
      return null;
    });

  const check = () =>
    run(2, "check", async () => {
      const lines: string[] = [];
      for (const s of [shop!, repair!]) {
        const r = await apiJson(`/api/sites/${s.id}/file-check`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
        const list = (r.data?.filesCheck as { checks: { status: string }[] } | undefined)?.checks;
        if (!list) return reasonSentence(String(r.data?.reason || "backend_unavailable"));
        lines.push(`${s.origin === SHOP ? "VoltParts" : "Mendwell"}: ${list.filter((c) => c.status === "passed").length} of ${list.length} checks pass`);
        setChecks([...lines]);
      }
      return null;
    });

  async function feed(origin: string, field: string) {
    if (!(await ask(origin, "read its public data"))) return "declined" as const;
    const declaration = await fetch(origin + "/.well-known/w3gent.json", { credentials: "omit", cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
    const watch = watchBlock(declaration, origin, field);
    if (!watch) return null;
    const got = await previewFeed(watch as unknown as WatchDecl, { ask });
    return got.ok ? got.items : null;
  }

  const read = () =>
    run(3, "read", async () => {
      setFacts(null);
      // One shop failing never loses the other's answer.
      const parts = await feed(SHOP, "stock").catch(() => null);
      const slots = await feed(REPAIR, "days_to_next_slot").catch(() => null);
      const trouble = [
        ["VoltParts", parts],
        ["Mendwell", slots],
      ].flatMap(([name, got]) => (got === "declined" ? [`${name as string}: not read, you didn't allow it.`] : got ? [] : [`${name as string}: couldn't be read just now.`]));
      const list = (got: typeof parts) => (Array.isArray(got) ? got : []);
      if (Array.isArray(parts) || Array.isArray(slots)) setFacts({ part: partFacts(list(parts)), days: slotFacts(list(slots)) });
      return trouble.length ? trouble.join(" ") : null;
    });

  const error = (step: number) =>
    problem?.step === step ? (
      <p role="alert" className="text-warn">
        {problem.text}
      </p>
    ) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {dialog}
      {changeDialog}
      <PageHeader title="Fix a Zorvane 7A screen" intro="One trip across two separate websites: VoltParts sells the part, Mendwell does the repair. Everything you see happens for real." />
      <ol className="space-y-3">
        <Step n={1} title="Connect both shops" proves="Two independent agentic websites. Nothing is contacted until you press a button.">
          {connected ? (
            <p data-testid="trip-connected" className="text-good">
              Both shops are connected.
            </p>
          ) : (
            <button type="button" className="ws-btn" disabled={busy !== null} onClick={() => void connect()}>
              {busy === "connect" ? "Connecting…" : "Add both shops"}
            </button>
          )}
          {error(1)}
        </Step>
        <Step n={2} title="Check they are what they say" proves="W3GENT's server reads each shop's agent files.">
          <button type="button" className="ws-ghost" disabled={!connected || busy !== null} onClick={() => void check()}>
            {busy === "check" ? "Checking…" : "Check their files"}
          </button>
          {checks ? (
            <ul data-testid="trip-checked" role="status">
              {checks.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          ) : null}
          {shop ? (
            <Link href={`/app/s/${shop.id}/health#network`} className="text-ember underline underline-offset-4">
              Run a full live test of VoltParts
            </Link>
          ) : null}
          {error(2)}
        </Step>
        <Step n={3} title="Ask both shops" proves="One question; each shop's own agent answers, after your consent.">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="ws-ghost" disabled={busy !== null} onClick={() => void read()}>
              {busy === "read" ? "Reading…" : "Read their public data"}
            </button>
            <button type="button" className="ws-btn" disabled={!date} onClick={() => agent.open(bothShopsQuestion(date))}>
              Ask the agents
            </button>
          </div>
          <p className="text-xs text-faint">The question is put in the chat box; press Send there. If the box stays empty, wait a few seconds and press the button again. The free AI usually takes under a minute.</p>
          {facts ? (
            <dl data-testid="trip-facts" role="status" className="grid gap-2 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-faint">VoltParts publishes</dt>
                <dd className="text-ink">{facts.part ? `${facts.part.sku}: ${String(facts.part.stock)} in stock${facts.part.price ? `, ₹${String(facts.part.price)}` : ""}` : "No data"}</dd>
              </div>
              <div>
                <dt className="text-xs text-faint">Mendwell publishes</dt>
                <dd className="text-ink">{typeof facts.days !== "number" ? "No data" : `Next screen slot in ${facts.days} day${facts.days === 1 ? "" : "s"}`}</dd>
              </div>
            </dl>
          ) : null}
          {error(3)}
        </Step>
        <Step n={4} title="Wait for the sold-out screen" proves="W3GENT keeps checking with this tab closed.">
          <p>It alerts you when VoltParts really restocks it, which may not happen during your visit. Carry on with the next step meanwhile; the alert waits in your Inbox.</p>
          <Link href="/app/waits/new?pick=screen" className="ws-ghost inline-flex">
            Start waiting
          </Link>
        </Step>
        <Step n={5} title="Book the repair" proves="An action on another website, finished in its own window with your approval.">
          <button type="button" className="ws-ghost" disabled={!date} onClick={() => agent.open(bookingRequest(date))}>
            Prepare the booking
          </button>
          <p className="text-xs text-faint">A real booking on the demo shop. Mendwell gives you the receipt; there is no payment.</p>
        </Step>
        <Step n={6} title="Reuse it on your own page" proves="A capability the shop allows, shown anywhere.">
          {shop ? (
            <Link href={`/app/s/${shop.id}/actions`} className="ws-ghost inline-flex" onClick={markTourDone}>
              Share VoltParts&apos; live stock (press Read them first)
            </Link>
          ) : (
            <p>Connect the shops first.</p>
          )}
        </Step>
      </ol>
    </div>
  );
}
