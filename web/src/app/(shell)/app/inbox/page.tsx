"use client";
import Link from "next/link";
import { nowWords, watchTitle } from "@/lib/app/wait-words.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import Skeleton from "@/components/app/Skeleton";
import { apiJson } from "@/components/app/reuse";
import { InstallOffer } from "@/components/shell/InstallSupport";
import { IconBell, IconReceipt } from "@/components/shell/icons";
import type { Inbox, InboxAlert, InboxReceipt } from "@/components/app/o2-types";
import type { Watch } from "@/components/app/watch";
import { CADENCE_WORDS } from "@/components/app/watch";
import { PageHead, SectionHead } from "@/components/ui/Panel";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import Status from "@/components/ui/Status";
import RelTime from "@/components/ui/RelTime";
import { Empty, LoadError } from "@/components/ui/Empty";
import { useToast } from "@/components/ui/Toast";

const CACHE = "w3g_inbox_cache";
type Cached = { at: string; inbox: Inbox };
type Tab = "all" | "needs" | "alerts" | "receipts";

function readCache(): Cached | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || "null");
    return c && c.inbox && typeof c.at === "string" ? c : null;
  } catch {
    return null;
  }
}

function Waiting({ a, onDismiss }: { a: InboxAlert; onDismiss: () => void }) {
  return (
    <div data-testid="waiting-alert" className="u-r flex-wrap">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ember/10 text-ember-ink" aria-hidden="true">
        <IconBell size={16} />
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <div className="u-t truncate">{a.title}</div>
        <div className="u-sub truncate">
          {a.provider} · {nowWords(a.field, a.observed)} · <RelTime at={a.createdAt} />
          {a.startedFrom ? ` · Started from ${a.startedFrom}` : ""}
        </div>
      </div>
      {/* On a phone the actions take their own line, so the two buttons never overlap the text. */}
      <div className="u-end w-full justify-end tab:w-auto">
        <Status tone="need" className="hidden tab:inline-flex">
          Needs you
        </Status>
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          Not now
        </Button>
        <ButtonLink href={a.url} variant="primary" size="sm">
          Review
        </ButtonLink>
      </div>
    </div>
  );
}

function Row({ x }: { x: InboxAlert | InboxReceipt }) {
  const alert = x.kind === "alert";
  const title = alert ? x.title : x.summary || `${x.provider} receipt`;
  const sub = alert ? `${x.provider} · ${nowWords(x.field, x.observed)}${x.startedFrom ? ` · Started from ${x.startedFrom}` : ""}` : `${x.provider}${x.reference ? ` · ${x.reference}` : ""}`;
  return (
    <Link href={x.url} className="u-r">
      <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${alert ? "bg-ember/10 text-ember-ink" : "bg-good/10 text-good"}`} aria-hidden="true">
        {alert ? <IconBell size={16} /> : <IconReceipt size={16} />}
      </span>
      <div className="min-w-0 flex-1">
        <div className={`truncate ${alert && !x.seen ? "font-semibold" : "font-medium"}`}>{title}</div>
        <div className="u-sub truncate">{sub}</div>
      </div>
      <div className="u-end">
        {alert ? null : <Status tone={x.status === "confirmed" ? "ok" : "warn"}>{x.status === "confirmed" ? "Confirmed" : "Unknown"}</Status>}
        <RelTime at={x.createdAt} className="text-faint" />
      </div>
    </Link>
  );
}

// The Inbox: what your waits found, and receipts from sites.
export default function InboxPage() {
  const toast = useToast();
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [offlineAt, setOfflineAt] = useState<string | null>(null);
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [receiptsThisMonth, setReceiptsThisMonth] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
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
      const c = readCache();
      if (c) setInbox(c.inbox);
      else setFailed(true);
    }
    const [w, rc] = await Promise.all([apiJson("/api/watches"), apiJson("/api/receipts")]);
    if (w.ok) setWatches((w.data?.watches as Watch[]) ?? []);
    if (rc.ok) {
      const month = new Date().toISOString().slice(0, 7);
      setReceiptsThisMonth(((rc.data?.receipts as { createdAt: string }[]) ?? []).filter((x) => x.createdAt.slice(0, 7) === month).length);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  // Not now hides it at once; if the server refuses, it comes back and says so.
  const dismiss = async (a: InboxAlert) => {
    setInbox((i) => (i ? { ...i, waiting: i.waiting.filter((x) => x.id !== a.id) } : i));
    const r = await apiJson("/api/inbox/dismiss", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ eventId: a.id }) });
    if (!r.ok) {
      setInbox((i) => (i ? { ...i, waiting: [a, ...i.waiting].sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1)) } : i));
      toast("Couldn't hide that alert. It's back in the list.");
    }
  };
  const markSeen = async () => {
    const r = await apiJson("/api/inbox/seen", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    if (!r.ok) return toast("Couldn't mark them as seen. Try again in a moment.");
    setInbox((i) => (i ? { ...i, unread: 0, latest: i.latest.map((x) => (x.kind === "alert" ? { ...x, seen: true } : x)) } : i));
    window.dispatchEvent(new CustomEvent("w3gent:unread", { detail: 0 }));
  };

  const waitingIds = useMemo(() => new Set(inbox?.waiting.map((a) => a.id) ?? []), [inbox]);
  const rest = (inbox?.latest ?? []).filter((x) => !waitingIds.has(x.id));
  const alerts = rest.filter((x) => x.kind === "alert");
  const receipts = rest.filter((x) => x.kind === "receipt");
  const counts = { all: (inbox?.waiting.length ?? 0) + rest.length, needs: inbox?.waiting.length ?? 0, alerts: alerts.length, receipts: receipts.length };
  const shownWaiting = tab === "all" || tab === "needs" ? (inbox?.waiting ?? []) : [];
  const shownRest = tab === "all" ? rest : tab === "alerts" ? alerts : tab === "receipts" ? receipts : [];
  const empty = inbox && !inbox.waiting.length && !inbox.latest.length;

  return (
    <div>
      <PageHead title="Inbox" meta="What your waits found, and receipts from sites">
        {inbox?.unread ? (
          <Button onClick={() => void markSeen()} data-testid="mark-seen">
            Mark all as seen
          </Button>
        ) : null}
        <InstallOffer />
      </PageHead>
      {offlineAt ? (
        <p role="status" data-testid="inbox-offline" className="u-pn mb-4 border-warn/25 px-4 py-3 text-sm">
          You&apos;re offline. Showing what W3GENT had at {new Date(offlineAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.
        </p>
      ) : null}

      {failed ? (
        <LoadError what="your inbox" onRetry={() => void load()} />
      ) : !inbox ? (
        <Skeleton shape="rows" count={5} />
      ) : empty ? (
        <Empty
          action={
            <ButtonLink href="/app/waits/new" size="sm">
              Start a wait
            </ButtonLink>
          }
        >
          Nothing here yet. When a wait finds what you&apos;re waiting for, the alert lands here. The receipt follows once you confirm on the site.
        </Empty>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-7 desk:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <div>
            <Tabs
              label="Show"
              value={tab}
              onChange={(k) => setTab(k as Tab)}
              items={[
                { key: "all", label: "All", count: counts.all || "" },
                { key: "needs", label: "Needs you", count: counts.needs || "" },
                { key: "alerts", label: "Alerts", count: counts.alerts || "" },
                { key: "receipts", label: "Receipts", count: counts.receipts || "" },
              ]}
            >
              {shownWaiting.length || shownRest.length ? (
                <div className="u-pn u-rows">
                  {shownWaiting.map((a) => (
                    <Waiting key={a.id} a={a} onDismiss={() => void dismiss(a)} />
                  ))}
                  {shownRest.map((x) => (
                    <Row key={x.kind + x.id} x={x} />
                  ))}
                </div>
              ) : (
                <p className="u-pn u-pad text-[13px] text-faint">Nothing here for this tab.</p>
              )}
            </Tabs>
          </div>
          <aside className="space-y-7">
            <section>
              <SectionHead title="Your waits">
                <Link href="/app/waits" className="text-[13px] text-dim hover:text-ink">
                  Manage
                </Link>
              </SectionHead>
              {watches === null ? (
                <Skeleton shape="rows" count={3} />
              ) : watches.length ? (
                <ul className="u-pn u-rows">
                  {watches.slice(0, 3).map((w) => (
                    <li key={w.id}>
                      <Link href={`/app/waits/${w.id}`} className="u-r !min-h-[44px]">
                        <span className="min-w-0 flex-1 truncate font-medium">{watchTitle(w)}</span>
                        <span className="u-end text-xs text-faint">{w.status !== "active" ? w.status : w.lastMatch ? "true now" : (CADENCE_WORDS[w.cadence] ?? "")}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="u-pn u-pad text-[13px] text-faint">No waits yet.</p>
              )}
            </section>
            <section className="u-pn u-pad">
              <div className="text-[12.5px] text-dim">Receipts this month</div>
              <div className="u-num mt-1.5 text-[26px] leading-8 font-semibold">{receiptsThisMonth ?? "—"}</div>
              <ButtonLink href="/app/receipts" size="sm" className="mt-3">
                Open receipts
              </ButtonLink>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
