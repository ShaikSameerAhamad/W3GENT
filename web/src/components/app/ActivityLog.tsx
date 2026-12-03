"use client";
import { ensureWorkspace } from "@/lib/app/ensure.js";
import { useEffect, useState } from "react";
import Skeleton from "@/components/app/Skeleton";

type Item = { id: number; kind: string; detail: Record<string, unknown>; at: string };
type Chain = { count: number; head: string | null; startedAt: string | null; intact: boolean; brokenAt: number | null };

// The workspace's hash-linked activity (Plan 7b): whether the chain still verifies, its head, the
// export, and the latest 100 records.
export default function ActivityLog() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chain, setChain] = useState<Chain | null>(null);
  useEffect(() => {
    void (async () => {
      await ensureWorkspace();
      fetch("/api/activity?limit=100", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("activity " + r.status))))
        .then((d) => {
          if (!Array.isArray(d?.items)) throw new Error("bad activity");
          setItems(d.items);
        })
        .catch(() => setFailed(true));
      fetch("/api/activity/verify", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setChain(d && typeof d.intact === "boolean" ? d : null))
        .catch(() => null);
    })();
  }, []);

  return (
    <div className="space-y-4">
      {chain ? (
        <div data-testid="activity-chain" className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-well px-4 py-3 text-sm">
          <span className={`size-2.5 rounded-full ${chain.intact ? "bg-good" : "bg-warn"}`} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-ink">{chain.intact ? `Chain intact: ${chain.count} record${chain.count === 1 ? "" : "s"}` : `Chain broken at record ${chain.brokenAt}`}</span>
            {chain.head ? (
              <span className="block truncate text-xs text-faint">
                Head <span className="font-mono">{chain.head}</span>
                {chain.startedAt ? ` · since ${new Date(chain.startedAt).toLocaleString()}` : ""}
              </span>
            ) : null}
            <span className="mt-1 block text-xs text-faint">Each record includes the one before, so a change to an earlier record shows. It is W3GENT&apos;s own record, not a third-party attestation.</span>
          </span>
          {/* A JSON download from the API, not a page: Next's Link doesn't apply. */}
          <a href="/api/activity/export" download="w3gent-audit.json" className="ws-ghost">
            Download audit (JSON)
          </a>
        </div>
      ) : null}
      {failed ? (
        <p role="alert" className="text-sm text-dim">
          Activity couldn&apos;t be loaded right now. Try again in a moment.
        </p>
      ) : items === null ? (
        <Skeleton lines={4} />
      ) : items.length === 0 ? (
        <p className="text-sm text-dim">Nothing has happened in this workspace yet.</p>
      ) : (
        <ol className="divide-y divide-line text-sm">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
              <span className="font-mono text-[13px] text-ink">{item.kind}</span>
              <time className="text-xs text-faint" dateTime={item.at}>
                {new Date(item.at).toLocaleString()}
              </time>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
