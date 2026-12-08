"use client";
import Link from "next/link";
import { useState } from "react";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { apiJson } from "@/components/app/reuse";
import { CADENCE_WORDS, ERROR_WORDS, SHOP_LABEL, SHOP_RECEIPT, STATUS_WORDS, isShop, shopValue, when, type Watch } from "@/components/app/watch";

// One watch: what it checks, how the last checks went, and its controls.
export default function WatchCard({ watch: w, onChanged, link = true, partner }: { watch: Watch; onChanged: () => void; link?: boolean; partner?: Watch }) {
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const shop = isShop(w);
  const act = async (path: string, method = "POST") => {
    setError(null);
    const r = await apiJson(`/api/watches/${w.id}${path}`, { method, headers: { "content-type": "application/json" }, body: method === "POST" ? "{}" : undefined });
    if (!r.ok) return setError(reasonSentence(String(r.data?.reason || "backend_unavailable")));
    onChanged();
  };
  return (
    <section data-testid="watch-card" data-watch-id={w.id} className="space-y-2 rounded-lg border border-divider bg-surface p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{link ? <Link href={`/app/watches/${w.id}`} className="underline-offset-4 hover:underline">{w.describe.title}</Link> : w.describe.title}</h3>
        <span data-testid="watch-status" className={w.status === "active" ? "font-medium text-vermilion" : "text-muted"}>
          {shop && w.status === "withdrawn" ? "Withdrawn: this shop asked not to be watched" : (STATUS_WORDS[w.status] ?? w.status)}
        </span>
      </div>
      {shop ? (
        <p data-testid="shop-label" className="text-xs font-semibold tracking-wide text-warn uppercase">
          {SHOP_LABEL}
        </p>
      ) : null}
      <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        <div>
          <dt className="inline text-muted">Last value: </dt>
          <dd data-testid="watch-last-value" className="inline">
            {shop ? shopValue(w.field, w.lastValue) : (w.lastValue ?? "—")} ({w.lastMatch ? "true" : "not true"})
          </dd>
        </div>
        <div>
          <dt className="inline text-muted">Last checked by W3GENT&apos;s server: </dt>
          <dd data-testid="watch-last-checked" className="inline">
            {when(w.lastCheckedAt)}
          </dd>
        </div>
        {shop ? null : (
          <div>
            <dt className="inline text-muted">Provider&apos;s update time: </dt>
            <dd className="inline">{when(w.lastSourceTime)}</dd>
          </div>
        )}
        <div>
          <dt className="inline text-muted">Checks: </dt>
          <dd className="inline">{CADENCE_WORDS[w.cadence] ?? `${w.cadence} s`}</dd>
        </div>
      </dl>
      {w.stale ? (
        <p data-testid="watch-stale" className="text-xs">
          Stale: W3GENT hasn&apos;t had a good read since {when(w.lastOkAt)}, so it can&apos;t vouch for the current value.
        </p>
      ) : null}
      {w.lastError && w.failures > 0 ? (
        <p className="text-xs text-muted">
          Last check failed: {ERROR_WORDS[w.lastError] ?? w.lastError}. W3GENT retries less often until it works again.
        </p>
      ) : null}
      {w.pairId ? (
        <p data-testid="watch-pair" className="text-xs">
          Alerts only together with {partner ? partner.describe.title : "its other watch"}. Pause or delete acts on both.
        </p>
      ) : null}
      {w.requestedBy ? <p className="text-xs">Started from {w.requestedBy}, in W3GENT&apos;s own window.</p> : null}
      {w.tells ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span>{w.tells} is told when this fires</span>
          <button type="button" onClick={() => void act("/callback", "DELETE")} className="rounded-md border border-divider px-2 py-0.5 hover:border-vermilion">
            Stop telling {w.tells}
          </button>
        </div>
      ) : null}
      {shop ? (
        <p className="break-all text-xs text-muted">
          Read from the shop&apos;s public product data ·{" "}
          {w.pageUrl ? (
            <a href={w.pageUrl} target="_blank" rel="noopener noreferrer" className="underline">
              Product page
            </a>
          ) : (
            w.provider.origin
          )}{" "}
          · {SHOP_RECEIPT}
        </p>
      ) : (
        <p className="break-all text-xs text-muted">
          Feed: {w.feedUrl} · {w.provider.origin}
          {w.followupAction ? ` · offers ${w.followupAction} on a match` : ""}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {w.status === "active" ? (
          <button type="button" onClick={() => void act("/pause")} className="rounded-md border border-divider px-3 py-1 hover:border-vermilion">
            Pause
          </button>
        ) : null}
        {w.status === "paused" ? (
          <button type="button" onClick={() => void act("/resume")} className="rounded-md border border-divider px-3 py-1 hover:border-vermilion">
            Resume
          </button>
        ) : null}
        {confirmDelete ? (
          <>
            <span className="self-center text-xs">Delete this watch and its history?</span>
            <button type="button" onClick={() => void act("", "DELETE")} className="rounded-md bg-vermilion px-3 py-1 font-medium text-charcoal">
              Delete
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-md border border-divider px-3 py-1">
              Keep it
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="rounded-md border border-divider px-3 py-1 hover:border-vermilion">
            Delete…
          </button>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-vermilion">
          {error}
        </p>
      ) : null}
    </section>
  );
}
