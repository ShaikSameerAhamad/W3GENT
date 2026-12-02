"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeader from "@/components/app/PageHeader";
import Skeleton from "@/components/app/Skeleton";
import { apiJson } from "@/components/app/reuse";
import { InstallOffer } from "@/components/shell/InstallSupport";
import { IconBell, IconReceipt, IconEye } from "@/components/shell/icons";
import { ago, type Inbox, type InboxAlert, type InboxReceipt } from "@/components/app/o2-types";
import type { Watch } from "@/components/app/watch";
import { CADENCE_WORDS } from "@/components/app/watch";

const CACHE = "w3g_inbox_cache";
type Cached = { at: string; inbox: Inbox };
type Filter = "all" | "alerts" | "receipts";

function readCache(): Cached | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || "null");
    return c && c.inbox && typeof c.at === "string" ? c : null;
  } catch {
    return null;
  }
}

function WaitingCard({ a, onDismiss }: { a: InboxAlert; onDismiss: () => void }) {
  return (
    <article data-testid="waiting-alert" className="rounded-2xl border border-ember/25 bg-gradient-to-b from-ember/[0.09] to-transparent p-4">
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-dim">
        <span className="font-medium text-ember">Waiting for you</span>
        <span>· {ago(a.createdAt)}</span>
        {a.startedFrom ? <span className="rounded-full border border-line px-2 py-0.5">Started from {a.startedFrom}</span> : null}
      </p>
      <h3 className="mt-2 text-[16px] font-semibold text-ink">{a.title}</h3>
      <p className="mt-0.5 text-[13px] text-dim">
        {a.provider} · {a.field} is {a.observed}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={a.url} className="ws-btn">
          Review
        </Link>
        <button type="button" className="ws-ghost" onClick={onDismiss}>
          Not now
        </button>
      </div>
    </article>
  );
}

function Row({ x }: { x: InboxAlert | InboxReceipt }) {
  const alert = x.kind === "alert";
  const title = alert ? x.title : x.summary || `${x.provider} receipt`;
  const sub = alert ? `${x.provider} · ${x.field} became ${x.observed}${x.startedFrom ? ` · Started from ${x.startedFrom}` : ""}` : `${x.provider}${x.reference ? ` · ${x.reference}` : ""} · ${x.status === "confirmed" ? "confirmed" : "outcome unknown"}`;
  return (
    <li>
      <Link href={x.url} className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3.5 rounded-[14px] px-3 py-3 hover:bg-white/[0.03]">
        <span className={`flex size-10 items-center justify-center rounded-xl ${alert ? "bg-ember/[0.12] text-ember" : "bg-good/[0.1] text-good"}`} aria-hidden="true">
          {alert ? <IconBell size={18} /> : <IconReceipt size={18} />}
        </span>
        <span className="min-w-0">
          <span className={`block truncate text-sm ${alert && !x.seen ? "font-semibold text-ink" : "text-ink"}`}>{title}</span>
          <span className="block truncate text-xs text-faint">{sub}</span>
        </span>
        <span className="text-xs text-faint">{ago(x.createdAt)}</span>
      </Link>
    </li>
  );
}

// The Inbox (design 7.15): what W3GENT's background agents found while you were away.
export default function InboxPage() {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [offlineAt, setOfflineAt] = useState<string | null>(null);
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [receiptsThisMonth, setReceiptsThisMonth] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const r = await apiJson("/api/inbox");
    if (r.ok && r.data) {
      const fresh = r.data as unknown as Inbox;
      setInbox(fresh);
      setOfflineAt(null);
      try {
        localStorage.setItem(CACHE, JSON.stringify({ at: new Date().toISOString(), inbox: fresh }));
      } catch {}
    } else if (r.status === 0) {
      // No connection: the last copy, said so. Nothing is retried in a loop.
      const c = readCache();
      setInbox(c?.inbox ?? { ok: true, unread: 0, waiting: [], latest: [] });
      setOfflineAt(c?.at ?? new Date().toISOString());
    } else {
      setFailed(true);
      setInbox(readCache()?.inbox ?? { ok: true, unread: 0, waiting: [], latest: [] });
    }
    const [w, rc] = await Promise.all([apiJson("/api/watches"), apiJson("/api/receipts")]);
    if (w.ok) setWatches((w.data?.watches as Watch[]) ?? []);
    if (rc.ok) {
      const month = new Date().toISOString().slice(0, 7);
      setReceiptsThisMonth((((rc.data?.receipts as { createdAt: string }[]) ?? []).filter((x) => x.createdAt.slice(0, 7) === month)).length);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const dismiss = async (id: string) => {
    setInbox((i) => (i ? { ...i, waiting: i.waiting.filter((a) => a.id !== id) } : i));
    await apiJson("/api/inbox/dismiss", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ eventId: id }) });
  };
  const waitingIds = useMemo(() => new Set(inbox?.waiting.map((a) => a.id) ?? []), [inbox]);
  const latest = (inbox?.latest ?? []).filter((x) => !waitingIds.has(x.id)).filter((x) => filter === "all" || (filter === "alerts" ? x.kind === "alert" : x.kind === "receipt"));
  const empty = inbox && !inbox.waiting.length && !inbox.latest.length;

  return (
    <div className="space-y-4">
      <PageHeader title="Inbox" help="inbox" intro="What W3GENT's background agents found while you were away.">
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Show" className="flex rounded-[10px] border border-line bg-well p-[3px]">
            {(["all", "alerts", "receipts"] as Filter[]).map((f) => (
              <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className={`rounded-[7px] px-3 py-1.5 text-xs ${filter === f ? "bg-[#22262e] text-ink shadow-[0_1px_2px_rgba(0,0,0,.4)]" : "text-dim"}`}>
                {f === "all" ? "All" : f === "alerts" ? "Alerts" : "Receipts"}
              </button>
            ))}
          </div>
          <InstallOffer />
        </div>
      </PageHeader>
      {failed ? (
        <p role="alert" className="text-sm text-warn">
          W3GENT couldn&apos;t load your inbox. Try again in a moment.
        </p>
      ) : null}
      {offlineAt ? (
        <p role="status" data-testid="inbox-offline" className="rounded-xl border border-warn/25 bg-warn/[0.07] px-4 py-3 text-sm text-ink">
          You&apos;re offline. Showing what W3GENT had at {new Date(offlineAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.
        </p>
      ) : null}

      {!inbox ? (
        <div className="ws-panel p-5">
          <Skeleton lines={5} />
        </div>
      ) : empty ? (
        <div className="ws-panel flex flex-wrap items-center gap-3 p-5 text-sm">
          <IconEye size={18} className="text-faint" />
          <span className="flex-1 text-dim">Nothing yet. Start a watch and alerts land here.</span>
          <Link href="/app/watches" className="ws-ghost">
            Start a watch
          </Link>
        </div>
      ) : (
        <div className="grid items-start gap-4 desk:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            {inbox.waiting.length && filter !== "receipts" ? (
              <section aria-labelledby="waiting-h" className="space-y-3">
                <h2 id="waiting-h" className="px-1 text-[15px] font-semibold">
                  Waiting for you
                </h2>
                {inbox.waiting.map((a) => (
                  <WaitingCard key={a.id} a={a} onDismiss={() => void dismiss(a.id)} />
                ))}
              </section>
            ) : null}
            <section aria-labelledby="latest-h" className="ws-panel p-2">
              <h2 id="latest-h" className="px-3 pt-3 pb-1 text-[15px] font-semibold">
                Latest
              </h2>
              {latest.length ? <ul>{latest.map((x) => <Row key={x.kind + x.id} x={x} />)}</ul> : <p className="px-3 pb-3 text-sm text-dim">Nothing here for this filter.</p>}
            </section>
          </div>
          <aside className="space-y-4">
            <section className="ws-panel p-5">
              <div className="mb-2 flex items-center">
                <h2 className="flex-1 text-[15px] font-semibold">Your watches</h2>
                <Link href="/app/watches" className="text-xs text-ember hover:text-[#ffb08f]">
                  Manage
                </Link>
              </div>
              {watches === null ? (
                <Skeleton lines={3} />
              ) : watches.length ? (
                <ul className="divide-y divide-line">
                  {watches.slice(0, 3).map((w) => (
                    <li key={w.id} className="flex items-center gap-3 py-2.5 text-sm">
                      <Link href={`/app/watches/${w.id}`} className="min-w-0 flex-1 truncate text-ink hover:text-ember">
                        {w.describe.title}
                      </Link>
                      <span className="text-xs text-faint">{w.status !== "active" ? w.status : w.lastMatch ? "true now" : CADENCE_WORDS[w.cadence] ?? ""}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-dim">No watches yet.</p>
              )}
            </section>
            <section className="ws-panel p-5">
              <h2 className="text-[15px] font-semibold">Receipts this month</h2>
              <p className="mt-1 text-[32px] font-semibold tracking-[-0.02em] tabular-nums">{receiptsThisMonth ?? "—"}</p>
              <Link href="/app/receipts" className="ws-ghost mt-2">
                Open receipts
              </Link>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
