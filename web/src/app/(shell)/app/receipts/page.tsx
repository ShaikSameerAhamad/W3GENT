"use client";
import { useCallback, useEffect, useState } from "react";
import Skeleton from "@/components/app/Skeleton";
import { apiJson } from "@/components/app/reuse";
import { IconReceipt } from "@/components/shell/icons";
import { ago, type Receipt } from "@/components/app/o2-types";
import { evidenceLine } from "@/lib/app/analytics.js";
import { PageHead } from "@/components/ui/Panel";
import { Button, ButtonLink } from "@/components/ui/Button";
import Status from "@/components/ui/Status";
import RelTime from "@/components/ui/RelTime";
import { Empty, LoadError } from "@/components/ui/Empty";

const CHECK_WORDS: Record<string, (r: Receipt) => string> = {
  valid: (r) => `Provider confirms: ${r.check!.providerStatus} (checked ${ago(r.check!.checkedAt)})`,
  not_found: () => "The provider says it has no such receipt.",
  mismatch: () => "The provider answered for a different reference.",
  unreachable: () => "Couldn't reach the provider's check link. Try again later.",
};
const via = (r: Receipt) => (r.via === "watch" ? "From a wait's alert" : r.via === "chat" ? "Made in the agent chat" : "From a share link") + (r.startedFrom ? ` · Started from ${r.startedFrom}` : "");
const tone = (r: Receipt) => (r.status === "unknown" ? "warn" : r.check?.result === "valid" ? "ok" : r.check ? "bad" : "idle");
const word = (r: Receipt) => (r.status === "unknown" ? "Outcome unknown" : r.check?.result === "valid" ? "Confirmed by the site" : r.check ? "Check failed" : "Confirmed");

function ReceiptRow({ r, busy, onCheck }: { r: Receipt; busy: boolean; onCheck: () => void }) {
  return (
    <article id={r.id} data-testid="receipt" className="scroll-mt-16 px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${r.status === "confirmed" ? "bg-good/10 text-good" : "bg-warn/10 text-warn"}`} aria-hidden="true">
          <IconReceipt size={16} />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="truncate font-medium">{r.summary || `${r.provider} · ${r.actionName}`}</h2>
          <div className="u-sub">
            {r.provider}
            {r.reference ? (
              <>
                {" · "}
                <span className="u-mono text-dim">{r.reference}</span>
              </>
            ) : null}
            {" · "}
            <RelTime at={r.createdAt} />
            {" · "}
            {via(r)}
          </div>
        </div>
        <div className="u-end">
          <Status tone={tone(r)}>{word(r)}</Status>
          {r.verifyUrl && r.status === "confirmed" ? (
            <Button size="sm" disabled={busy} onClick={onCheck}>
              {busy ? "Checking…" : "Check with provider"}
            </Button>
          ) : null}
        </div>
      </div>
      <p role="status" className={`mt-2 pl-11 text-[13px] ${r.check?.result === "valid" ? "text-good" : r.check ? "text-warn" : "text-dim"}`}>
        {r.status === "unknown" ? `Outcome unknown. Check with ${r.provider} directly; W3GENT doesn't retry.` : r.check ? CHECK_WORDS[r.check.result](r) : r.verifyUrl ? "Not checked yet." : "This provider gives no check link."}
      </p>
      {r.evidence ? (
        <p data-testid="receipt-evidence" className="u-mono mt-1 pl-11 text-[11px] leading-relaxed text-faint">
          {evidenceLine(r)}
        </p>
      ) : null}
    </article>
  );
}

// Receipts: every receipt a site gave you through W3GENT, checked with that site's own check link.
export default function ReceiptsPage() {
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [source, setSource] = useState("");
  const load = useCallback(async () => {
    setFailed(false);
    const r = await apiJson("/api/receipts");
    if (!r.ok) return setFailed(true);
    setReceipts((r.data?.receipts as Receipt[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const check = async (id: string | "all") => {
    setBusy(id);
    setError(null);
    const r = await apiJson(id === "all" ? "/api/receipts/check" : `/api/receipts/${id}/check`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    setBusy(null);
    if (r.status === 429) return setError("You've checked many receipts today. Try again tomorrow.");
    if (!r.ok) return setError("The check didn't run. Try again in a moment.");
    if (id === "all") setReceipts((r.data?.receipts as Receipt[]) ?? []);
    else setReceipts((list) => (list ?? []).map((x) => (x.id === id ? (r.data!.receipt as Receipt) : x)));
  };
  const exportFile = async () => {
    const r = await apiJson("/api/receipts/export");
    if (!r.ok || !r.data) return setError("The export didn't run. Try again in a moment.");
    const url = URL.createObjectURL(new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "w3gent-receipts.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const checkable = (receipts ?? []).some((r) => r.verifyUrl && r.status === "confirmed");
  const sources = [...new Set((receipts ?? []).map((r) => r.provider))].sort();
  const shown = (receipts ?? []).filter((r) => !source || r.provider === source);

  return (
    <div>
      <PageHead title="Receipts" meta="Each one checked with the site's own check link. W3GENT never holds your booking or order.">
        {receipts?.length ? (
          <>
            {sources.length > 1 ? (
              <label className="flex items-center gap-2 text-[13px] text-dim">
                <span className="sr-only tab:not-sr-only">Source</span>
                <select className="u-in !h-8 !w-auto" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Source">
                  <option value="">All sites</option>
                  {sources.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {checkable ? (
              <Button disabled={busy !== null} onClick={() => void check("all")}>
                {busy === "all" ? "Checking…" : "Check all"}
              </Button>
            ) : null}
            <Button onClick={() => void exportFile()}>Export</Button>
          </>
        ) : null}
      </PageHead>
      {error ? (
        <p role="alert" className="mb-4 text-sm text-warn">
          {error}
        </p>
      ) : null}
      {failed ? (
        <LoadError what="your receipts" onRetry={() => void load()} />
      ) : receipts === null ? (
        <Skeleton shape="rows" count={4} />
      ) : !receipts.length ? (
        <Empty
          action={
            <ButtonLink href="/app/tour" size="sm">
              Take the guided tour
            </ButtonLink>
          }
        >
          No receipts yet. When you confirm something in a site&apos;s own window, the site&apos;s receipt appears here and W3GENT checks it with that site. W3GENT never holds your order.
        </Empty>
      ) : (
        <div className="u-pn u-rows">
          {shown.map((r) => (
            <ReceiptRow key={r.id} r={r} busy={busy === r.id} onCheck={() => void check(r.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
