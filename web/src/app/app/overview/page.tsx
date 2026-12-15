"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import PageHeader from "@/components/app/PageHeader";
import Skeleton from "@/components/app/Skeleton";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";
import { useSites } from "@/components/shell/useSites";
import { STATUS_WORDS, isShop, type Watch } from "@/components/app/watch";
import { activityWords } from "@/lib/app/activity-words.js";

type Activity = { id: number; kind: string; at: string };
const PUBLIC_FILES = [
  { href: "/agent-manifest.json", label: "agent-manifest.json" },
  { href: "/w3gent.network.json", label: "w3gent.network.json" },
  { href: "/links.json", label: "links.json" },
];
const getJson = (path: string) =>
  fetch(path, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);

function Stat({ id, label, value, href }: { id: string; label: string; value: number | null; href: string }) {
  return (
    <Link href={href} className="ws-panel block p-4 hover:border-ember/40">
      <span className="block text-xs text-faint">{label}</span>
      <span data-testid={id} className="mt-1 block text-2xl font-semibold text-ink">
        {value ?? "—"}
      </span>
    </Link>
  );
}

function Section({ title, more, children }: { title: string; more?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="ws-panel space-y-3 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {more ? (
          <Link href={more.href} className="text-[13px] text-ember hover:text-[#ffb08f]">
            {more.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

// The workspace at a glance: its sites, watches, alerts, receipts and latest activity, each linking to
// its own page. Everything here is read from the same records those pages read.
export default function Overview() {
  const ws = useWorkspace();
  const { sites } = useSites();
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [unread, setUnread] = useState<number | null>(null);
  const [receipts, setReceipts] = useState<number | null>(null);
  const [activity, setActivity] = useState<Activity[] | null>(null);

  useEffect(() => {
    if (ws.status !== "ready") return;
    void getJson("/api/watches").then((d) => {
      setWatches(Array.isArray(d?.watches) ? d.watches : []);
      setUnread(Number(d?.unread ?? 0));
    });
    void getJson("/api/receipts").then((d) => setReceipts(Array.isArray(d?.receipts) ? d.receipts.length : 0));
    void getJson("/api/activity?limit=6").then((d) => setActivity(Array.isArray(d?.items) ? d.items : []));
  }, [ws.status]);

  if (ws.status !== "ready") {
    return (
      <div>
        <PageHeader title="Dashboard" />
        {ws.status === "loading" ? (
          <Skeleton lines={4} />
        ) : (
          <p role="status" className="ws-panel p-4 text-sm text-dim">
            {STATUS_MESSAGES[ws.status]}
          </p>
        )}
      </div>
    );
  }

  const active = watches?.filter((w) => w.status === "active").length ?? null;
  return (
    <div className="space-y-4">
      <PageHeader title="Dashboard" intro="Everything in this browser's workspace at a glance. Each part opens its own page." />

      <div className="grid grid-cols-2 gap-3 desk:grid-cols-4">
        <Stat id="overview-sites" label="Sites" value={sites ? sites.length : null} href="/app/discover" />
        <Stat id="overview-watches" label="Active watches" value={active} href="/app/watches" />
        <Stat id="overview-alerts" label="New alerts" value={unread} href="/app/inbox" />
        <Stat id="overview-receipts" label="Receipts" value={receipts} href="/app/receipts" />
      </div>

      <div className="grid gap-4 desk:grid-cols-2">
        <Section title="Your sites" more={{ href: "/app/discover", label: "Discover" }}>
          {sites === null ? (
            <Skeleton lines={2} />
          ) : sites.length === 0 ? (
            <p className="text-sm text-dim">
              No sites yet.{" "}
              <Link href="/app/add-site" className="text-ember hover:text-[#ffb08f]">
                Add your site
              </Link>{" "}
              or find one on Discover.
            </p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {sites.map((s) => (
                <li key={s.id} data-testid="overview-site" className="flex items-baseline justify-between gap-3 py-2">
                  <Link href={`/app/s/${s.id}`} className="min-w-0 truncate text-ink hover:text-ember">
                    {s.networkName}
                  </Link>
                  <span className={`shrink-0 text-xs ${s.verified ? "text-good" : "text-faint"}`}>{s.verified ? "Yours, verified" : "Following"}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Watches" more={{ href: "/app/watches", label: "All watches" }}>
          {watches === null ? (
            <Skeleton lines={2} />
          ) : watches.length === 0 ? (
            <p className="text-sm text-dim">
              No watches yet.{" "}
              <Link href="/app/watches" className="text-ember hover:text-[#ffb08f]">
                Watch a feed or a shop&apos;s product
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {watches.slice(0, 6).map((w) => (
                <li key={w.id} data-testid="overview-watch" className="flex items-baseline justify-between gap-3 py-2">
                  <Link href={`/app/watches/${w.id}`} className="min-w-0 truncate text-ink hover:text-ember">
                    {w.describe.title}
                  </Link>
                  <span className={`shrink-0 text-xs ${w.status === "active" && !w.stale ? "text-good" : "text-faint"}`}>
                    {w.stale ? "Stale" : (STATUS_WORDS[w.status] ?? w.status)}
                    {isShop(w) ? " · shop" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Recent activity" more={{ href: "/app/settings#activity", label: "All activity" }}>
          {activity === null ? (
            <Skeleton lines={3} />
          ) : activity.length === 0 ? (
            <p className="text-sm text-dim">Nothing has happened in this workspace yet.</p>
          ) : (
            <ol className="divide-y divide-line text-sm">
              {activity.map((a) => (
                <li key={a.id} data-testid="overview-activity" className="flex items-baseline justify-between gap-3 py-2">
                  <span className="text-ink">{activityWords(a.kind)}</span>
                  <time className="shrink-0 text-xs text-faint" dateTime={a.at}>
                    {new Date(a.at).toLocaleString()}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </Section>

        <Section title="This workspace" more={{ href: "/app/settings", label: "Settings" }}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <div className="col-span-2">
              <dt className="text-xs text-faint">Workspace</dt>
              <dd data-testid="workspace-id" className="break-all font-mono text-[13px] text-ink">
                {ws.workspace!.id}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-faint">Created</dt>
              <dd className="text-ink">{new Date(ws.workspace!.createdAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt className="text-xs text-faint">Activity records</dt>
              <dd className="text-ink">{ws.counts!.activity}</dd>
            </div>
            <div>
              <dt className="text-xs text-faint">Live tests</dt>
              <dd className="text-ink">{ws.counts!.tests ?? 0}</dd>
            </div>
            <div>
              <dt className="text-xs text-faint">Connections</dt>
              <dd className="text-ink">{ws.counts!.connections ?? 0}</dd>
            </div>
          </dl>
          <p className="text-xs text-faint">This workspace belongs to this browser only. W3GENT&apos;s public agent files:</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[13px]">
            {PUBLIC_FILES.map((f) => (
              <li key={f.href}>
                {/* Static files, not pages. */}
                <a className="text-ember hover:text-[#ffb08f]" href={f.href}>
                  {f.label}
                </a>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
