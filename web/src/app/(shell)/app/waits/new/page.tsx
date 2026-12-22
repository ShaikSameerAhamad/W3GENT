"use client";
// New wait: one "Product or site" box that says what it found, the real example items to try, and
// "Alert me when …" for that source. W3GENT asks before contacting any site.
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import SourceDetect, { type Source } from "@/components/wait/SourceDetect";
import SentenceBuilder, { prepareSite } from "@/components/wait/SentenceBuilder";
import ShopWatchComposer from "@/components/app/ShopWatchComposer";
import WatchComposer from "@/components/app/WatchComposer";
import PairComposer from "@/components/app/PairComposer";
import { useConsent } from "@/components/app/useConsent";
import { useChangeReview } from "@/components/app/ChangeReview";
import { apiJson, type Capability } from "@/components/app/reuse";
import { isShop, type Watch } from "@/components/app/watch";
import { EXAMPLES } from "@/lib/app/wait.js";
import { pairStart } from "@/lib/app/wait-words.js";
import { PageHead, SectionHead } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";
import Skeleton from "@/components/app/Skeleton";

const watchable = (c: Capability) => Boolean(c.watch) && c.basis === "declared" && c.effect === "read";
const PAIR = [EXAMPLES.find((x) => x.id === "part")!, EXAMPLES.find((x) => x.id === "slot")!];

// The source, kept in the address so a reload or a shared link opens the same card.
function fromParams(p: URLSearchParams): Source | { kind: "capability"; id: string } | null {
  if (p.get("pick") && EXAMPLES.some((x) => x.id === p.get("pick"))) return { kind: "pick", id: p.get("pick")! };
  if (p.get("pair") === "1") return { kind: "pair" };
  if (p.get("capability")) return { kind: "capability", id: p.get("capability")! };
  if (p.get("url")) return { kind: "woo", url: p.get("url")!, name: "" };
  if (p.get("site")) return { kind: "site", origin: p.get("site")!, name: new URL(p.get("site")!, "https://x.invalid").host };
  return null;
}
function toQuery(s: Source): string {
  if (s.kind === "pick") return `?pick=${s.id}`;
  if (s.kind === "pair") return "?pair=1";
  if (s.kind === "woo") return `?url=${encodeURIComponent(s.url)}`;
  return `?site=${encodeURIComponent(s.origin)}`;
}

function Timeline({ source }: { source: Source | null }) {
  const woo = source?.kind === "woo";
  const pair = source?.kind === "pair";
  const steps = [
    ["W3GENT checks for you", `${woo ? "Every 15 minutes or hourly" : "Every minute or as often as the site allows"}, on its own server. You can close this tab.`],
    ["You get one alert", "In your Inbox and as a notification, the moment it comes true."],
    ["You decide", woo ? "Open the shop and buy it there." : pair ? "A two-step plan: reserve the part, then book the repair, each in that site's own window." : "Confirm in the site's own window. Nothing happens without you."],
    ["You keep the receipt", woo ? "Shops without W3GENT files don't issue receipts." : "The site's receipt lands in Receipts, checked with the site."],
  ];
  return (
    <ol className="relative ml-1.5 space-y-5 border-l border-line pl-5">
      {steps.map(([t, w]) => (
        <li key={t} className="relative">
          <span className="absolute top-1.5 -left-[25px] size-2 rounded-full bg-line2" aria-hidden="true" />
          <div className="text-[13.5px] font-medium">{t}</div>
          <div className="text-[12.5px] text-faint">{w}</div>
        </li>
      ))}
    </ol>
  );
}

// Part and slot together: both example sites, then the two-site builder.
function PairWait({ ask, review, onDone }: { ask: Parameters<typeof prepareSite>[1]; review: Parameters<typeof prepareSite>[2]; onDone: () => void }) {
  const [caps, setCaps] = useState<Capability[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setProblem(null);
    setCaps(null);
    void (async () => {
      for (const x of PAIR) {
        const got = await prepareSite(x.provider, ask, review);
        if ("problem" in got) return setProblem(`${x.who}: ${got.problem}`);
      }
      const c = await apiJson("/api/capabilities");
      setCaps(((c.data?.capabilities as Capability[]) ?? []).filter(watchable).filter((x) => PAIR.some((p) => x.bridgeUrl.startsWith(p.provider + "/"))));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  if (problem)
    return (
      <div role="alert" className="u-pn u-pad space-y-3 text-sm">
        <p>{problem}</p>
        <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </Button>
      </div>
    );
  if (!caps)
    return (
      <div role="status" aria-label="Reading both sites" className="u-pn u-pad">
        <Skeleton shape="lines" count={3} />
      </div>
    );
  return (
    <div className="u-pn p-5">
      <p className="mb-3 text-xs text-faint">Alert me when both are true</p>
      <PairComposer caps={caps} ask={ask} start={pairStart(caps, EXAMPLES)} onActivated={onDone} />
    </div>
  );
}

function CapabilityWait({ id, ask, onStarted }: { id: string; ask: Parameters<typeof prepareSite>[1]; onStarted: (id: string) => void }) {
  const [cap, setCap] = useState<Capability | null | undefined>(undefined);
  useEffect(() => {
    void apiJson("/api/capabilities").then((c) => setCap(((c.data?.capabilities as Capability[]) ?? []).find((x) => x.id === id && watchable(x)) ?? null));
  }, [id]);
  if (cap === undefined) return <Skeleton shape="lines" count={3} />;
  if (!cap) return <p className="u-pn u-pad text-sm">That feed isn&apos;t in this workspace any more. Paste the site&apos;s address above.</p>;
  return <WatchComposer cap={cap} ask={ask} onActivated={(w) => onStarted(w.id)} />;
}

function NewWait() {
  const router = useRouter();
  const params = useSearchParams();
  const { ask, dialog } = useConsent();
  const { review, dialog: changeDialog } = useChangeReview();
  const initial = useMemo(() => fromParams(params), [params]);
  const [shopFull, setShopFull] = useState(false);
  useEffect(() => {
    void apiJson("/api/watches").then((w) => setShopFull(((w.data?.watches as Watch[]) ?? []).filter(isShop).length >= 5));
  }, []);
  // What the box found (a site's fields, a product's name) is kept while the address says the same source.
  const [chosen, setChosen] = useState<Source | null>(null);
  const choose = useCallback(
    (s: Source) => {
      setChosen(s);
      router.replace("/app/waits/new" + toQuery(s), { scroll: false });
    },
    [router],
  );
  const started = (id: string) => router.push(`/app/waits/${id}`);
  const fromAddress = initial && initial.kind !== "capability" ? initial : null;
  const source = chosen && fromAddress && toQuery(chosen) === toQuery(fromAddress) ? chosen : fromAddress;
  const example = source?.kind === "pick" ? (EXAMPLES.find((x) => x.id === source.id) ?? null) : null;

  return (
    <div>
      {dialog}
      {changeDialog}
      <PageHead title="New wait" meta="Tell W3GENT what you're waiting for. It keeps checking with this tab closed and alerts you once." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 desk:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <SourceDetect source={source} onSource={choose} />
          {initial?.kind === "capability" ? <CapabilityWait id={initial.id} ask={ask} onStarted={started} /> : null}
          {source?.kind === "pick" && example ? <SentenceBuilder key={example.id} example={example} site={example.provider} ask={ask} review={review} onStarted={started} /> : null}
          {source?.kind === "site" ? <SentenceBuilder key={source.origin} example={null} site={source.origin} ask={ask} review={review} onStarted={started} /> : null}
          {source?.kind === "woo" ? <ShopWatchComposer key={source.url} initialUrl={source.url} full={shopFull} onActivated={(w) => started(w.id)} /> : null}
          {source?.kind === "pair" ? <PairWait ask={ask} review={review} onDone={() => router.push("/app/waits")} /> : null}
          {!initial ? <p className="u-pn u-pad text-[13px] text-faint">Paste a product page or a site&apos;s address, or pick one of the real items above.</p> : null}
        </div>
        <aside>
          <SectionHead title="What happens next" />
          <Timeline source={source} />
          <p className="mt-6 border-t border-line pt-4 text-[13px] text-dim">
            New to W3GENT?{" "}
            <Link href="/app/tour" className="text-ink underline underline-offset-4">
              Take the guided tour
            </Link>
            : two real repair sites, from their files to a booking you confirm.
          </p>
        </aside>
      </div>
    </div>
  );
}

export default function NewWaitPage() {
  return (
    <Suspense fallback={<Skeleton shape="lines" count={4} />}>
      <NewWait />
    </Suspense>
  );
}
