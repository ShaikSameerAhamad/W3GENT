"use client";
import PageHeader from "@/components/app/PageHeader";
import Skeleton from "@/components/app/Skeleton";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import PairComposer from "@/components/app/PairComposer";
import WatchComposer from "@/components/app/WatchComposer";
import WatchCard from "@/components/app/WatchCard";
import { useConsent } from "@/components/app/useConsent";
import { apiJson, type Capability } from "@/components/app/reuse";
import ShopWatchComposer from "@/components/app/ShopWatchComposer";
import { isShop, type Watch } from "@/components/app/watch";

// A capability can be watched when its provider's own declaration says so (a `watch` block on a read).
const watchable = (c: Capability) => Boolean(c.watch) && c.basis === "declared" && c.effect === "read";

function Watches() {
  const { ask, dialog } = useConsent();
  const params = useSearchParams();
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [caps, setCaps] = useState<Capability[]>([]);
  const [chosen, setChosen] = useState<string | null>(params.get("capability"));
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const [w, c] = await Promise.all([apiJson("/api/watches"), apiJson("/api/capabilities")]);
    if (!w.ok) return setFailed(true);
    setFailed(false);
    setWatches((w.data?.watches as Watch[]) ?? []);
    setUnread(Number(w.data?.unread ?? 0));
    setCaps(((c.data?.capabilities as Capability[]) ?? []).filter(watchable));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const cap = caps.find((c) => c.id === chosen) ?? null;

  return (
    <div className="space-y-6">
      {dialog}
      <PageHeader title="Watches" help="watches" intro="Agents that work while you're away: W3GENT's server checks a number a site publishes and alerts you once when your condition comes true." />
      {failed ? (
        <p role="alert" className="text-sm">
          Backend unavailable. Try again in a moment.
        </p>
      ) : null}
      {unread ? (
        <p data-testid="watch-unread" className="text-sm">
          {unread} new alert{unread === 1 ? "" : "s"}. Open a watch to see {unread === 1 ? "it" : "them"}.
        </p>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Create a watch</h2>
        {caps.length ? (
          <div className="flex flex-wrap gap-2 text-sm">
            {caps.map((c) => (
              <button key={c.id} type="button" onClick={() => setChosen(c.id)} aria-pressed={chosen === c.id} className={`rounded-md border px-3 py-1.5 ${chosen === c.id ? "border-vermilion" : "border-divider hover:border-vermilion"}`}>
                {c.providerName} · <span className="font-mono">{c.actionName}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">
            No site in this workspace declares a feed that can be watched yet. Open one of <Link href="/app" className="underline">your sites</Link>, or add one on <Link href="/app/discover" className="underline">Discover</Link>, and read what it lets other sites call on its Actions &amp; kit page first. Or watch a product on any WooCommerce shop below.
          </p>
        )}
        {cap ? (
          <WatchComposer
            key={cap.id}
            cap={cap}
            ask={ask}
            onActivated={() => {
              setChosen(null);
              void load();
            }}
          />
        ) : null}
        <ShopWatchComposer full={(watches ?? []).filter(isShop).length >= 5} onActivated={() => void load()} />
      </section>

      {new Set(caps.map((c) => c.providerName)).size > 1 ? (
        <details className="ws-panel p-4">
          <summary className="cursor-pointer text-sm font-semibold">Watch two things together</summary>
          <div className="mt-3">
            <PairComposer caps={caps} ask={ask} onActivated={() => void load()} />
          </div>
        </details>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Your watches</h2>
        {watches?.length ? watches.map((w) => <WatchCard key={w.id} watch={w} partner={w.pairId ? watches.find((x) => x.pairId === w.pairId && x.id !== w.id) : undefined} onChanged={() => void load()} />) : watches ? <p className="text-sm text-muted">No watches yet. Open a site that publishes a watchable feed, or paste a shop&apos;s product page above.</p> : <div className="ws-panel p-5"><Skeleton lines={3} /></div>}
      </section>
    </div>
  );
}

export default function WatchesPage() {
  return (
    <Suspense fallback={<Skeleton lines={4} className="mt-6" />}>
      <Watches />
    </Suspense>
  );
}
