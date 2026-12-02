"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import PageHeader from "@/components/app/PageHeader";
import Skeleton from "@/components/app/Skeleton";
import { apiJson } from "@/components/app/reuse";
import { IconReceipt } from "@/components/shell/icons";
import { ago, type Receipt } from "@/components/app/o2-types";

const CHECK_WORDS: Record<string, (r: Receipt) => string> = {
  valid: (r) => `Provider confirms: ${r.check!.providerStatus} (checked ${ago(r.check!.checkedAt)})`,
  not_found: () => "The provider says it has no such receipt.",
  mismatch: () => "The provider answered for a different reference.",
  unreachable: () => "Couldn't reach the provider's check link. Try again later.",
};
const via = (r: Receipt) => (r.via === "watch" ? "From a watch alert" : "From a share link") + (r.startedFrom ? ` · Started from ${r.startedFrom}` : "");

function ReceiptCard({ r, busy, onCheck }: { r: Receipt; busy: boolean; onCheck: () => void }) {
  const e = r.evidence;
  return (
    <article id={r.id} data-testid="receipt" className="ws-panel scroll-mt-4 space-y-2.5 p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${r.status === "confirmed" ? "bg-good/[0.1] text-good" : "bg-warn/[0.1] text-warn"}`} aria-hidden="true">
          <IconReceipt size={18} />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="text-[15px] font-semibold text-ink">{r.summary || `${r.provider} · ${r.actionName}`}</h2>
          <p className="text-xs text-faint">
            {r.provider}
            {r.reference ? (
              <>
                {" · "}
                <span className="font-mono text-dim">{r.reference}</span>
              </>
            ) : null}
            {" · "}
            {ago(r.createdAt)}
          </p>
          <p className="text-xs text-faint">{via(r)}</p>
        </div>
        {r.verifyUrl && r.status === "confirmed" ? (
          <button type="button" className="ws-ghost" disabled={busy} onClick={onCheck}>
            {busy ? "Checking…" : "Check with provider"}
          </button>
        ) : null}
      </div>
      <p role="status" className={`text-[13px] ${r.check?.result === "valid" ? "text-good" : r.check ? "text-warn" : "text-dim"}`}>
        {r.status === "unknown" ? `Outcome unknown. Check with ${r.provider} directly; W3GENT doesn't retry.` : r.check ? CHECK_WORDS[r.check.result](r) : r.verifyUrl ? "Not checked yet." : "This provider gives no check link."}
      </p>
      {e ? (
        <p data-testid="receipt-evidence" className="font-mono text-[11px] leading-relaxed text-faint">
          Seen at confirm: {e.value !== null ? `stock ${e.value}` : "value not recorded"}
          {e.revision ? ` · revision ${e.revision}` : ""}
          {e.sourceTime ? ` · source time ${e.sourceTime}` : ""}
          {e.declarationHash ? ` · declaration ${e.declarationHash.slice(0, 12)}` : ""}
        </p>
      ) : null}
    </article>
  );
}

// The receipts wallet (design 7.15): every provider receipt, checked with the provider's own link.
export default function ReceiptsPage() {
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await apiJson("/api/receipts");
    if (!r.ok) return setError("W3GENT couldn't load your receipts. Try again in a moment.");
    setReceipts((r.data?.receipts as Receipt[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  // A receipt's own field name is the watched field: show it in the evidence line.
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

  return (
    <div className="space-y-4">
      <PageHeader title="Receipts" help="receipts" intro="Every receipt a provider gave you through W3GENT. W3GENT checks each one with the provider's own check link; it never holds your booking or order.">
        {receipts?.length ? (
          <div className="flex gap-2">
            {checkable ? (
              <button type="button" className="ws-ghost" disabled={busy !== null} onClick={() => void check("all")}>
                {busy === "all" ? "Checking…" : "Check all"}
              </button>
            ) : null}
            <button type="button" className="ws-ghost" onClick={() => void exportFile()}>
              Export
            </button>
          </div>
        ) : null}
      </PageHeader>
      {error ? (
        <p role="alert" className="text-sm text-warn">
          {error}
        </p>
      ) : null}
      {receipts === null && !error ? (
        <div className="ws-panel p-5">
          <Skeleton lines={4} />
        </div>
      ) : null}
      {receipts && !receipts.length ? (
        <div className="ws-panel flex flex-wrap items-center gap-3 p-5 text-sm">
          <IconReceipt size={18} className="text-faint" />
          <span className="flex-1 text-dim">No receipts yet. When you act on an alert or a share link, the provider&apos;s receipt lands here.</span>
          <Link href="/app/inbox" className="ws-ghost">
            Open your inbox
          </Link>
        </div>
      ) : null}
      {receipts?.map((r) => (
        <ReceiptCard key={r.id} r={r} busy={busy === r.id} onCheck={() => void check(r.id)} />
      ))}
    </div>
  );
}
