"use client";
import { useEffect, useMemo, useState } from "react";
import { shuffleWithSeed, applyFilters, whyHere, orderSeed, type IndexEntry } from "@/lib/agentic/order.js";

type Index = { entries: IndexEntry[]; nandaUnavailable?: boolean; directoryUnavailable?: boolean };
type Filter = "all" | "directory" | "listed" | "nanda";

// W3GENT's open index: no ranking, this visitor's own shuffled order, filters that only hide.
export default function OpenIndex({ onImport, disabled }: { onImport: (entry: IndexEntry) => void; disabled?: boolean }) {
  const [index, setIndex] = useState<Index | null | "error">(null);
  const [seed, setSeed] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [text, setText] = useState("");

  useEffect(() => {
    setSeed(orderSeed());
    fetch("/api/index", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setIndex(Array.isArray(d?.entries) ? d : "error"))
      .catch(() => setIndex("error"));
  }, []);

  const shown = useMemo(() => {
    if (!index || index === "error" || !seed) return [];
    const ordered = shuffleWithSeed(index.entries, seed);
    return applyFilters(ordered, {
      source: filter === "directory" || filter === "listed" ? filter : undefined,
      nandaOnly: filter === "nanda",
      text,
    });
  }, [index, seed, filter, text]);

  return (
    <section className="space-y-3" aria-labelledby="open-index-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="open-index-title" className="text-sm font-semibold">
          Open index of agentic sites
        </h2>
        <p className="text-xs text-muted">
          No ranking: your own shuffled order.{" "}
          <a href="/app/docs#index-rules" className="text-vermilion underline underline-offset-4">
            How it works
          </a>{" "}
          ·{" "}
          <a href="/index.json" className="text-vermilion underline underline-offset-4">
            Download index.json
          </a>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="sr-only" htmlFor="index-filter">
          Show
        </label>
        <select id="index-filter" aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="rounded-md border border-divider bg-charcoal px-2 py-1.5">
          <option value="all">All sites</option>
          <option value="directory">In the official directory</option>
          <option value="listed">Listed by owner</option>
          <option value="nanda">Also in NANDA Index</option>
        </select>
        <input aria-label="Search the index" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search names and descriptions" className="min-w-0 flex-1 basis-40 rounded-md border border-divider bg-charcoal px-3 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-vermilion" />
        <button type="button" onClick={() => setSeed(orderSeed({ replace: true }))} className="rounded-md border border-divider px-3 py-1.5 hover:border-vermilion">
          Shuffle again
        </button>
      </div>
      {index === null ? <p role="status" className="text-sm text-muted">Loading the open index…</p> : null}
      {index === "error" ? <p role="alert" className="text-sm text-muted">The open index couldn&apos;t be loaded right now.</p> : null}
      {index && index !== "error" && index.directoryUnavailable ? <p role="status" className="text-xs text-muted">The official directory couldn&apos;t be read just now, so only listed sites are shown.</p> : null}
      {index && index !== "error" && index.nandaUnavailable ? <p role="status" className="text-xs text-muted">NANDA Index couldn&apos;t be reached just now, so &quot;also in NANDA Index&quot; isn&apos;t shown.</p> : null}
      {index && index !== "error" ? (
        shown.length ? (
          <ul data-testid="open-index" className="divide-y divide-divider rounded-lg border border-divider bg-surface text-sm">
            {shown.map((e) => (
              <li key={e.url + "|" + (e.networkUrls[0] || "")} data-testid="index-entry" data-url={e.url} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 basis-60 space-y-1">
                  <p className="font-medium">{e.name}</p>
                  {e.description ? <p className="text-muted">{e.description}</p> : null}
                  <p className="break-all font-mono text-xs text-muted">{e.networkUrls[0] || e.url}</p>
                  <ul aria-label="Why it's here" className="flex flex-wrap gap-1.5 pt-1">
                    {whyHere(e).map((w) => (
                      <li key={w} className="rounded border border-divider px-1.5 py-0.5 text-[11px] text-muted">
                        {w}
                      </li>
                    ))}
                  </ul>
                </div>
                <button type="button" disabled={disabled} onClick={() => onImport(e)} className="rounded-md border border-divider px-3 py-1.5 outline-none hover:border-vermilion focus-visible:ring-2 focus-visible:ring-vermilion disabled:opacity-50">
                  Import {e.name}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No sites match.</p>
        )
      ) : null}
    </section>
  );
}
