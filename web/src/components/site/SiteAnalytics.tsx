"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Skeleton from "@/components/app/Skeleton";
import AnalyticsTiles from "@/components/site/AnalyticsTiles";
import CallsChart from "@/components/site/CallsChart";
import CallersTable from "@/components/site/CallersTable";
import { DemandList } from "@/components/site/DemandPanel";
import { useAnalytics } from "@/components/site/useAnalytics";
import { sinceLines } from "@/lib/app/analytics.js";

const PERIODS: { days: 1 | 7 | 30; label: string }[] = [
  { days: 1, label: "Today" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
];
const seenKey = (id: string) => "w3g_seen:" + id;

// "Since your last visit": site events newer than this browser's last Overview of the site.
function SinceLastVisit({ id, events }: { id: string; events: Parameters<typeof sinceLines>[0] }) {
  const [seenAt, setSeenAt] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    try {
      setSeenAt(localStorage.getItem(seenKey(id)));
    } catch {
      setSeenAt(null);
    }
    // Leaving the Overview marks everything shown as seen.
    return () => {
      try {
        localStorage.setItem(seenKey(id), new Date().toISOString());
      } catch {}
    };
  }, [id]);
  if (seenAt === undefined) return null;
  const lines = sinceLines(events, seenAt);
  if (!lines.length) return null;
  return (
    <section data-testid="since-last-visit" className="ws-panel p-5">
      <h2 className="mb-2 text-[15px] font-semibold">Since your last visit</h2>
      <ul className="space-y-1.5 text-sm text-dim">
        {lines.map((l, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-ember" aria-hidden="true" />
            {l}
          </li>
        ))}
      </ul>
    </section>
  );
}

// The verified Overview's analytics (owner design §7.1): period control, three tiles, the calls
// chart beside who's waiting, then who called and what changed since the last visit.
export default function SiteAnalytics({ id }: { id: string }) {
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const { data, error } = useAnalytics(id, days);
  const demo = process.env.NEXT_PUBLIC_DEMO_DASHBOARD;
  if (error) return <p role="alert" className="ws-panel p-5 text-sm text-warn">{error}</p>;
  const quiet = data && !data.calls.total && data.waiting.watching == null && data.alerts.alerts == null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-xs text-faint">Through W3GENT{data?.countingSince ? ` · counting since ${new Date(data.countingSince + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : ""}</p>
        <div role="tablist" aria-label="Period" className="flex rounded-[10px] border border-line bg-well p-[3px]">
          {PERIODS.map((p) => (
            <button key={p.days} type="button" role="tab" aria-selected={days === p.days} onClick={() => setDays(p.days)} className={`rounded-[7px] px-3 py-1.5 text-xs ${days === p.days ? "bg-[#22262e] text-ink shadow-[0_1px_2px_rgba(0,0,0,.4)]" : "text-dim"}`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {!data ? (
        <div className="grid gap-3.5 tab:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="ws-panel p-4">
              <Skeleton lines={3} />
            </div>
          ))}
        </div>
      ) : (
        <>
          <AnalyticsTiles a={data} base={`/app/s/${id}`} />
          {quiet && demo ? (
            <p className="px-1 text-xs text-faint">
              No traffic yet.{" "}
              <a href={demo} className="text-ember hover:text-[#ffb08f]">
                See what this looks like with traffic
              </a>
            </p>
          ) : null}
          <div className="grid gap-4 desk:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <CallsChart a={data} />
            <section className="ws-panel p-5">
              <div className="mb-1 flex items-center">
                <h2 className="flex-1 text-[15px] font-semibold">Who&apos;s waiting</h2>
                <Link href={`/app/s/${id}/waiting`} className="text-xs text-ember hover:text-[#ffb08f]">
                  See all
                </Link>
              </div>
              {data.waiting.rootOnly ? <p className="text-sm text-dim">Who&apos;s waiting is shown for sites at the root of their origin, because watch feeds are declared per origin.</p> : <DemandList items={data.waiting.items} hiddenItems={data.waiting.hiddenItems} limit={3} />}
              <p className="mt-2 text-[11px] text-faint">Items with fewer than 3 watchers stay private.</p>
            </section>
          </div>
          <div className="grid gap-4 desk:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <section className="ws-panel p-5">
              <div className="mb-2 flex items-center">
                <h2 className="flex-1 text-[15px] font-semibold">Who called</h2>
                <Link href={`/app/s/${id}/callers`} className="text-xs text-ember hover:text-[#ffb08f]">
                  See all
                </Link>
              </div>
              <CallersTable a={data} limit={4} base={`/app/s/${id}`} />
            </section>
            <SinceLastVisit id={id} events={data.events} />
          </div>
        </>
      )}
    </div>
  );
}
