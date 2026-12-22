"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiJson } from "@/components/app/reuse";
import { useSites } from "@/components/shell/useSites";
import { dashboardModel, type DashboardModel } from "@/lib/app/dashboard.js";
import type { Inbox, SiteEvent } from "@/components/app/o2-types";
import { PageHead, SectionHead } from "@/components/ui/Panel";
import { ButtonLink, Button } from "@/components/ui/Button";
import Kpi from "@/components/ui/Kpi";
import RelTime from "@/components/ui/RelTime";
import { LoadError } from "@/components/ui/Empty";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";
import { useToast } from "@/components/ui/Toast";
import Skeleton from "@/components/app/Skeleton";
import EmptyDashboard from "@/components/dashboard/EmptyDashboard";
import { IconPlus, IconCheck, IconArrowRight } from "@/components/shell/icons";

const LAST = "w3g:lastDashboardVisit";
const TOUR = "w3g:tourDone";
const HIDE = "w3g:getStartedHidden";
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};

type Raw = { inbox: Inbox; watches: { status: string }[]; receipts: unknown[]; siteEvents: { siteId: string; siteName: string; events: SiteEvent[] | undefined }[] };
const STEPS = { wait: { label: "Start a wait", href: "/app/waits/new" }, confirm: { label: "Confirm an alert in the site's window", href: "/app/inbox" }, tour: { label: "Take the guided tour", href: "/app/tour" }, site: { label: "Add a site you run", href: "/app/add-site" } } as const;

// The Dashboard: what needs you, the four counts, what changed since your last visit and Get started.
// Every number comes from the workspace's own records; a part that can't load says so, with Retry.
export default function Dashboard() {
  const ws = useWorkspace();
  const { sites, yours, example } = useSites();
  const toast = useToast();
  const [raw, setRaw] = useState<Raw | null>(null);
  const [failed, setFailed] = useState(false);
  const [prefs, setPrefs] = useState<{ lastVisit: string | null; tourDone: boolean; hidden: boolean } | null>(null);
  const [hiddenAlerts, setHiddenAlerts] = useState<string[]>([]);

  useEffect(() => {
    // Read the previous visit once, then mark this one.
    setPrefs({ lastVisit: read(LAST), tourDone: read(TOUR) === "1", hidden: read(HIDE) === "1" });
    write(LAST, new Date().toISOString());
  }, []);

  const load = useCallback(async () => {
    if (!sites) return;
    setFailed(false);
    const [i, w, r] = await Promise.all([apiJson("/api/inbox"), apiJson("/api/watches"), apiJson("/api/receipts")]);
    if (!i.ok || !w.ok || !r.ok) return setFailed(true);
    const siteEvents = await Promise.all(
      sites
        .filter((s) => s.verified)
        .map(async (s) => {
          const a = await apiJson(`/api/sites/${s.id}/analytics?days=7`);
          return { siteId: s.id, siteName: s.networkName, events: a.ok ? ((a.data?.events as SiteEvent[] | undefined) ?? []) : [] };
        }),
    );
    setRaw({ inbox: i.data as unknown as Inbox, watches: (w.data?.watches as { status: string }[]) ?? [], receipts: (r.data?.receipts as unknown[]) ?? [], siteEvents });
  }, [sites]);
  useEffect(() => {
    void load();
  }, [load]);

  // No cookie, backend down or the new-workspace limit: say which, instead of an empty Dashboard.
  if (ws.status !== "ready" && ws.status !== "loading") return (
    <div>
      <PageHead title="Dashboard" />
      <p role="status" className="u-pn u-pad text-sm text-dim">
        {STATUS_MESSAGES[ws.status]}
      </p>
    </div>
  );
  if (failed) return (
    <div>
      <PageHead title="Dashboard" />
      <LoadError what="your workspace" onRetry={() => void load()} />
    </div>
  );
  if (!raw || !prefs || !sites) return (
    <div>
      <PageHead title="Dashboard" meta="What needs you, and what changed since you last looked" />
      <Skeleton shape="tiles" count={4} />
      <Skeleton shape="rows" count={4} className="mt-8" />
    </div>
  );

  const inbox = { ...raw.inbox, waiting: raw.inbox.waiting.filter((a) => !hiddenAlerts.includes(a.id)) };
  const m: DashboardModel = dashboardModel({ inbox, watches: raw.watches, receipts: raw.receipts, sites, siteEvents: raw.siteEvents, lastVisit: prefs.lastVisit, tourDone: prefs.tourDone, dismissedGetStarted: prefs.hidden });
  if (m.empty) return <EmptyDashboard example={example} />;

  const notNow = async (id: string) => {
    setHiddenAlerts((h) => [...h, id]);
    const r = await apiJson("/api/inbox/dismiss", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ eventId: id }) });
    if (!r.ok) {
      setHiddenAlerts((h) => h.filter((x) => x !== id));
      toast("Couldn't hide that alert. It's back in the list.");
    }
  };
  const done = m.getStarted.items.filter((i) => i.done).length;
  const total = raw.watches.length;
  const c = m.callout;
  return (
    <div data-testid="dashboard">
      <PageHead title="Dashboard" meta="What needs you, and what changed since you last looked">
        <ButtonLink href="/app/waits/new" variant="primary">
          <IconPlus size={15} />
          New wait
        </ButtonLink>
      </PageHead>

      {c ? (
        <div className="u-callout u-r !py-3.5" data-testid="dashboard-callout">
          <div className="min-w-0 flex-1">
            <div className="u-t">{c.title}</div>
            <div className="u-sub">
              {c.provider} · <RelTime at={c.createdAt} />
            </div>
          </div>
          <div className="u-end">
            <Button variant="ghost" size="sm" onClick={() => void notNow(c.id)}>
              Not now
            </Button>
            <ButtonLink href={c.url} variant="primary" size="sm">
              Open alert
            </ButtonLink>
          </div>
        </div>
      ) : null}

      <Kpi
        className={c ? "mt-6" : ""}
        items={[
          { label: "Waits running", value: String(m.counts.waitsRunning), detail: total === m.counts.waitsRunning ? (total ? "all of your waits" : "none yet") : `of ${total} waits`, href: "/app/waits", testId: "count-waits" },
          { label: "Needs you", value: String(m.counts.needsYou), detail: c ? `alert from ${c.provider}` : "nothing waiting on you", href: "/app/inbox", testId: "count-needs" },
          { label: "Receipts", value: String(m.counts.receipts), detail: "from sites' own windows", href: "/app/receipts", testId: "count-receipts" },
          { label: "My sites", value: String(m.counts.mySites), detail: m.counts.mySites ? "verified by you" : "none verified yet", href: yours[0] ? `/app/s/${yours[0].id}` : "/app/add-site", testId: "count-sites" },
        ]}
      />

      <div className={`mt-8 grid gap-7 ${m.getStarted.show ? "desk:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]" : ""}`}>
        <div className="min-w-0">
          <SectionHead title="Since your last visit">{prefs.lastVisit ? <RelTime at={prefs.lastVisit} className="text-xs text-faint" /> : null}</SectionHead>
          {m.since.length ? (
            <ul className="u-pn u-rows" data-testid="since">
              {m.since.map((s, i) => (
                <li key={i}>
                  <Link href={s.href} className="u-r">
                    {s.isNew ? <span className="size-1.5 shrink-0 rounded-full bg-ember" aria-label="New" /> : <span className="size-1.5 shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <div className="u-t truncate">{s.title}</div>
                      {s.detail ? <div className="u-sub truncate">{s.detail}</div> : null}
                    </div>
                    <span className="u-end text-faint">
                      <RelTime at={s.at} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="u-pn u-pad text-[13px] text-faint">Nothing new. Alerts, receipts and changes to your sites will show up here.</p>
          )}
          <Link href="/app/settings?tab=activity" className="u-b mt-3 -ml-2.5" data-v="ghost" data-size="sm">
            Full activity record
            <IconArrowRight size={14} />
          </Link>
        </div>
        {m.getStarted.show ? (
          <div>
            <SectionHead title="Get started">
              <span className="u-num text-xs text-faint" data-testid="get-started-count">
                {done} of {m.getStarted.items.length}
              </span>
            </SectionHead>
            <div className="u-pn">
              <div className="u-pad !pb-1.5">
                <div className="u-prog" role="progressbar" aria-label="Get started" aria-valuenow={done} aria-valuemin={0} aria-valuemax={m.getStarted.items.length}>
                  <i style={{ width: `${(done / m.getStarted.items.length) * 100}%` }} />
                </div>
              </div>
              <ul className="u-rows">
                {m.getStarted.items.map((it) => (
                  <li key={it.key}>
                    <Link href={STEPS[it.key].href} className="u-r !min-h-[44px]">
                      <span className="u-ck" data-on={it.done}>
                        {it.done ? <IconCheck size={11} /> : null}
                      </span>
                      <span className={it.done ? "text-faint line-through decoration-line2" : ""}>{STEPS[it.key].label}</span>
                      <span className="sr-only">{it.done ? "(done)" : ""}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="border-t border-line px-4 py-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-2.5"
                  onClick={() => {
                    write(HIDE, "1");
                    setPrefs((p) => (p ? { ...p, hidden: true } : p));
                  }}
                >
                  Hide this list
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
