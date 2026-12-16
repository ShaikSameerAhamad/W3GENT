"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { shuffleWithSeed, whyHere, orderSeed, type IndexEntry } from "@/lib/agentic/order.js";
import { CATEGORIES, filterIndex } from "@/lib/app/discover.js";
import { waitExamples } from "@/lib/app/wait.js";
import { useSites } from "@/components/shell/useSites";
import { Button } from "@/components/ui/Button";
import Skeleton from "@/components/app/Skeleton";
import SiteIcon from "@/components/shell/SiteIcon";

export type Entry = IndexEntry & { category?: string | null; capabilities?: string[] };
type Index = { entries: Entry[]; nandaUnavailable?: boolean; directoryUnavailable?: boolean };
type Source = "all" | "listed" | "directory" | "nanda";
const PAGE = 12;
const EX = waitExamples({ shop: process.env.NEXT_PUBLIC_DEMO_SHOP, repair: process.env.NEXT_PUBLIC_DEMO_REPAIR });
const SHOP = EX.find((x) => x.id === "part")!;
const REPAIR = EX.find((x) => x.id === "slot")!;
const origin = (u: string) => {
  try {
    return new URL(u).origin;
  } catch {
    return u;
  }
};

// W3GENT's open index: no ranking, this visitor's own shuffled order, filters that only hide.
export default function OpenIndex({ onImport, disabled, query }: { onImport: (entry: Entry) => void; disabled?: boolean; query: string }) {
  const { sites } = useSites();
  const [index, setIndex] = useState<Index | null | "error">(null);
  const [seed, setSeed] = useState<string | null>(null);
  const [source, setSource] = useState<Source>("all");
  const [category, setCategory] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setSeed(orderSeed());
    setIndex(null);
    fetch("/api/index", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setIndex(Array.isArray(d?.entries) ? d : "error"))
      .catch(() => setIndex("error"));
  }, [attempt]);
  useEffect(() => setLimit(PAGE), [query, source, category]);

  const ready = index && index !== "error" ? index : null;
  const { shown, uncategorised } = useMemo(() => {
    if (!ready || !seed) return { shown: [] as Entry[], uncategorised: 0 };
    return filterIndex(shuffleWithSeed(ready.entries, seed), { q: query, category, source });
  }, [ready, seed, query, category, source]);
  const present = new Set((ready?.entries ?? []).filter((e) => e.category).map((e) => e.category as string));
  const listed = (o: string) => (ready?.entries ?? []).some((e) => origin(e.url) === o && e.sources.includes("listed"));
  const pairing = ready && listed(SHOP.provider) && listed(REPAIR.provider);
  const added = (e: Entry) => (sites ?? []).find((s) => s.origin === origin(e.url) || e.networkUrls.includes(s.networkUrl));

  return (
    <section aria-labelledby="open-index-title">
      {pairing ? (
        <div className="u-callout u-r mb-6 !py-3.5" data-testid="pairing-banner">
          <div className="min-w-0 flex-1">
            <div className="u-t">
              {SHOP.who} and {REPAIR.who} work together
            </div>
            <div className="u-sub">Ask both, wait for the part, book the repair: the guided tour runs it on the real sites.</div>
          </div>
          <Link href="/app/tour" className="u-b" data-v="primary" data-size="sm">
            Take the guided tour
          </Link>
        </div>
      ) : null}

      <div className="u-sh flex-wrap gap-2">
        <h2 id="open-index-title" className="u-h2">
          Open index of agentic sites
        </h2>
        <p className="text-xs text-faint">
          No ranking: your own shuffled order.{" "}
          <a href="/app/docs#index-rules" className="text-dim underline underline-offset-4 hover:text-ink">
            How ordering works
          </a>{" "}
          ·{" "}
          <a href="/index.json" className="text-dim underline underline-offset-4 hover:text-ink">
            Download index.json
          </a>
        </p>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Category" className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={!category} onClick={() => setCategory(null)} className={`u-tag !h-7 !px-2.5 !text-[12.5px] ${!category ? "!border-ink !text-ink" : "hover:!text-ink"}`}>
            All
          </button>
          {CATEGORIES.filter((c) => present.has(c)).map((c) => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)} className={`u-tag !h-7 !px-2.5 !text-[12.5px] ${category === c ? "!border-ink !text-ink" : "hover:!text-ink"}`}>
              {c}
            </button>
          ))}
          {ready ? (
            <span className="self-center px-1 text-xs text-faint" data-testid="uncategorised">
              Uncategorised {uncategorised}
            </span>
          ) : null}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <select aria-label="Sources" value={source} onChange={(e) => setSource(e.target.value as Source)} className="u-in !h-8 !w-auto">
            <option value="all">All sources</option>
            <option value="listed">Listed by owner</option>
            <option value="directory">Official directory only</option>
            <option value="nanda">Also in NANDA Index</option>
          </select>
          <Button size="sm" onClick={() => setSeed(orderSeed({ replace: true }))}>
            Shuffle again
          </Button>
        </div>
      </div>

      {index === null ? <Skeleton shape="rows" count={4} /> : null}
      {index === "error" ? (
        <div role="alert" className="u-pn u-err u-empty flex items-center gap-3">
          <span className="flex-1">The open index couldn&apos;t be loaded right now.</span>
          <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
            Retry
          </Button>
        </div>
      ) : null}
      {ready?.directoryUnavailable ? <p role="status" className="mb-3 text-xs text-faint">The official directory couldn&apos;t be read just now, so only listed sites are shown.</p> : null}
      {ready?.nandaUnavailable ? <p role="status" className="mb-3 text-xs text-faint">NANDA Index couldn&apos;t be reached just now, so &quot;also in NANDA Index&quot; isn&apos;t shown.</p> : null}
      {ready ? (
        shown.length ? (
          <>
            <ul data-testid="open-index" className="grid grid-cols-1 gap-3 tab:grid-cols-2 desk:grid-cols-3">
              {shown.slice(0, limit).map((e) => {
                const have = added(e);
                return (
                  <li key={e.url + "|" + (e.networkUrls[0] || "")} data-testid="index-entry" data-url={e.url} className="u-pn flex min-w-0 flex-col gap-2.5 p-4">
                    <div className="flex items-start gap-2.5">
                      {have ? (
                        <SiteIcon id={have.id} name={e.name} />
                      ) : (
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line2 bg-raised text-[13px] font-semibold text-dim" aria-hidden="true">
                          {e.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{e.name}</p>
                        <p className="u-mono truncate text-[11.5px] text-faint">{(e.networkUrls[0] || e.url).replace(/^https?:\/\//, "")}</p>
                      </div>
                      {e.category ? <span className="u-tag">{e.category}</span> : null}
                    </div>
                    {e.description ? <p className="line-clamp-2 text-[13px] text-dim">{e.description}</p> : null}
                    {e.capabilities?.length ? (
                      <ul aria-label="What it can do" className="flex flex-wrap gap-1.5" data-testid="capability-tags">
                        {e.capabilities.map((t) => (
                          <li key={t} className="u-tag">
                            {t}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <ul aria-label="Why it's here" className="flex flex-col gap-0.5 text-[11.5px] text-faint">
                      {whyHere(e).map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                    <div className="mt-auto flex items-center gap-2 pt-1">
                      {have ? (
                        <Link href={`/app/s/${have.id}`} className="u-b" data-size="sm" aria-label={`Added: open ${e.name}`}>
                          Added · Open
                        </Link>
                      ) : (
                        <Button size="sm" disabled={disabled} onClick={() => onImport(e)} aria-label={`Import ${e.name}`}>
                          Add
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {shown.length > limit ? (
              <div className="mt-4 flex justify-center">
                <Button onClick={() => setLimit((n) => n + PAGE)}>Show more ({shown.length - limit})</Button>
              </div>
            ) : null}
          </>
        ) : (
          <p className="u-pn u-pad text-[13px] text-faint">No sites match.</p>
        )
      ) : null}
    </section>
  );
}
