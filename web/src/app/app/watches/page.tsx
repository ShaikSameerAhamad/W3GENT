"use client";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import WatchComposer from "@/components/app/WatchComposer";
import WatchCard from "@/components/app/WatchCard";
import { useConsent } from "@/components/app/useConsent";
import { apiJson, type Capability } from "@/components/app/reuse";
import type { Watch } from "@/components/app/watch";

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
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Watches</h1>
        <p className="max-w-2xl text-sm text-muted">
          A watch is an agent that works while you&apos;re away. W3GENT&apos;s server checks a public number a provider declares, such as a part&apos;s stock, even when every W3GENT tab is closed. When your condition becomes true you get one alert. Opening it rechecks in your browser, and anything that changes something happens in the provider&apos;s own window, after you confirm.{" "}
          <Link href="/app/docs#watches" className="underline">
            How watches work
          </Link>
        </p>
      </header>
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
            No site in this workspace declares a feed that can be watched yet. Open a site and read what it lets other sites call, on its <Link href="/app/capabilities" className="underline">Actions &amp; kit</Link> page, first.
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
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Your watches</h2>
        {watches?.length ? watches.map((w) => <WatchCard key={w.id} watch={w} onChanged={() => void load()} />) : <p className="text-sm text-muted">{watches ? "No watches yet." : "Loading…"}</p>}
      </section>
    </div>
  );
}

export default function WatchesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <Watches />
    </Suspense>
  );
}
