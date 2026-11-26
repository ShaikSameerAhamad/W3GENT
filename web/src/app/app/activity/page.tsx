"use client";
import { useEffect, useState } from "react";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";

type Item = { id: number; kind: string; detail: Record<string, unknown>; at: string };
type Chain = { count: number; head: string | null; startedAt: string | null; intact: boolean; brokenAt: number | null };

// The hash-linked trail (Plan 7b): whether it still verifies, its head, and the export.
function ChainStatus({ chain }: { chain: Chain }) {
  return (
    <section data-testid="activity-chain" className="space-y-1 rounded-lg border border-divider bg-surface p-4 text-sm">
      <p className="font-medium">{chain.intact ? `Chain intact: ${chain.count} record${chain.count === 1 ? "" : "s"}` : `Chain broken at record ${chain.brokenAt}`}</p>
      {chain.head ? (
        <p className="break-all text-xs">
          Head <span className="font-mono">{chain.head}</span>
          {chain.startedAt ? ` · since ${new Date(chain.startedAt).toLocaleString()}` : ""}
        </p>
      ) : null}
      <p className="text-xs text-muted">W3GENT&apos;s activity is hash-linked: each record includes the one before, so a change to an earlier record shows. It is W3GENT&apos;s own record, not a third-party attestation.</p>
      {/* A JSON download from the API, not a page: Next's Link doesn't apply. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/api/activity/export" download="w3gent-audit.json" className="text-xs underline">
        Download audit (JSON)
      </a>
    </section>
  );
}

export default function Activity() {
  const ws = useWorkspace();
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chain, setChain] = useState<Chain | null>(null);
  useEffect(() => {
    if (ws.status !== "ready") return;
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
  }, [ws.status]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
      {chain ? <ChainStatus chain={chain} /> : null}
      {ws.status !== "ready" ? (
        <p role="status" className="rounded-lg border border-divider bg-surface p-4 text-sm text-muted">
          {STATUS_MESSAGES[ws.status]}
        </p>
      ) : failed ? (
        <p role="alert" className="rounded-lg border border-divider bg-surface p-4 text-sm text-muted">
          Activity couldn&apos;t be loaded right now. Try again in a moment.
        </p>
      ) : items === null ? (
        <p role="status" className="text-sm text-muted">Loading activity…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted">Nothing has happened in this workspace yet.</p>
      ) : (
        <ol className="divide-y divide-divider rounded-lg border border-divider bg-surface text-sm">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
              <span className="font-mono">{item.kind}</span>
              <time className="text-muted" dateTime={item.at}>
                {new Date(item.at).toLocaleString()}
              </time>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
