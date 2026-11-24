"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { useConsent } from "@/components/app/useConsent";
import { useChangeReview } from "@/components/app/ChangeReview";
import { importSite } from "@/components/app/importSite";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";
import ListingPanel, { type Listing } from "@/components/app/ListingPanel";
import type { Verification } from "@/components/app/TrustCard";
import { parseSiteInput } from "@/lib/agentic/url.js";
import { readiness, AGENTIFY_URL, type ReadinessItem } from "@/lib/agentic/readiness.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import type { Snapshot } from "@/lib/agentic/snapshot.js";

type Detail = { site: { id: string; networkName: string; snapshot: Snapshot }; tests: { outcome: string }[]; verification: Verification | null; listing: Listing };
type State = { input: string; parsed: ReturnType<typeof parseSiteInput>; inspect: Parameters<typeof readiness>[0]["inspect"]; detail: Detail | null; reason?: string; detailText?: string };

const WORD = { done: "done", todo: "to do", failed: "needs a fix" } as const;

// "List your site": paste an address, see what's missing (with one-sentence fixes), prove you run
// it, and list it in W3GENT's open index. Uses the same consent and import as Discover.
export default function ListYourSite() {
  const ws = useWorkspace();
  const { ask, dialog } = useConsent();
  const { review, dialog: changeDialog } = useChangeReview();
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<State | null>(null);

  const loadDetail = useCallback(async (siteId: string) => {
    const r = await fetch(`/api/sites/${siteId}`, { cache: "no-store" }).catch(() => null);
    return r?.ok ? ((await r.json()) as Detail) : null;
  }, []);

  async function check(input: string) {
    setBusy(true);
    const parsed = parseSiteInput(input);
    if (!parsed.ok) {
      setState({ input, parsed, inspect: null, detail: null, reason: parsed.reason });
      setBusy(false);
      return;
    }
    const r = await importSite(input, { ask, source: "url", review }).catch(() => ({ ok: false as const, reason: "unknown" }));
    if (!r.ok) {
      setState({ input, parsed, inspect: { ok: false, reason: r.reason, detail: "detail" in r ? r.detail : undefined }, detail: null, reason: r.reason, detailText: "detail" in r ? r.detail : undefined });
    } else {
      const detail = await loadDetail(r.site.id);
      setState({ input, parsed, inspect: detail ? { ok: true, snapshot: detail.site.snapshot } : null, detail });
    }
    setBusy(false);
  }

  async function refresh() {
    if (!state?.detail) return;
    const detail = await loadDetail(state.detail.site.id);
    if (detail) setState({ ...state, detail, inspect: { ok: true, snapshot: detail.site.snapshot } });
  }

  async function verify(step: "verify" | "verify/check") {
    if (!state?.detail) return;
    await fetch(`/api/sites/${state.detail.site.id}/${step}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    await refresh();
  }

  const ready = state
    ? readiness({ parsed: state.parsed, inspect: state.inspect, verification: state.detail?.verification ?? null, latestTest: state.detail?.tests?.[0] ?? null, listing: state.detail?.listing ?? null })
    : null;
  const notAgentic = state?.reason === "manifest_not_found";
  const v = state?.detail?.verification;

  return (
    <div className="space-y-6">
      {dialog}
      {changeDialog}
      <h1 className="text-2xl font-semibold tracking-tight">List your site</h1>
      <p className="text-sm text-muted">
        Any business can be found in W3GENT&apos;s open index, whatever its size. Paste your site&apos;s address to see what&apos;s missing, prove you run it, and list it. Listing is free and there is no paid placement.
      </p>
      {ws.status !== "ready" ? <p role="status" className="rounded-lg border border-divider bg-surface p-4 text-sm text-muted">{STATUS_MESSAGES[ws.status]}</p> : null}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (address.trim()) void check(address.trim());
        }}
      >
        <input aria-label="Your site's address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="https://your-site.example" className="min-w-0 flex-1 rounded-md border border-divider bg-charcoal px-3 py-2 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-vermilion" />
        <button type="submit" disabled={busy || ws.status !== "ready"} className="rounded-md bg-vermilion px-4 py-2 text-sm font-medium text-charcoal disabled:opacity-50">
          {busy ? "Checking…" : "Check my site"}
        </button>
      </form>

      {notAgentic ? (
        <section role="status" className="space-y-1 rounded-lg border border-divider bg-surface p-4 text-sm">
          <p className="font-medium">This isn&apos;t an agentic site yet.</p>
          <p className="text-muted">
            An agentic site publishes its agents so other sites&apos; and visitors&apos; agents can use them. Cognizant&apos;s{" "}
            <a href={AGENTIFY_URL} className="text-vermilion underline underline-offset-4" target="_blank" rel="noreferrer">
              agentify-website guide
            </a>{" "}
            shows how to turn an existing website into one.
          </p>
        </section>
      ) : null}
      {state?.reason && !notAgentic ? <p className="text-sm text-muted">{reasonSentence(state.reason, state.detailText)}</p> : null}

      {ready ? (
        <section className="space-y-2 rounded-lg border border-divider bg-surface p-4 text-sm">
          <h2 className="font-semibold">Readiness checklist</h2>
          <ol data-testid="readiness" className="space-y-2">
            {ready.items.map((i: ReadinessItem) => (
              <li key={i.id} data-item={i.id} className="space-y-0.5">
                <p>
                  <span data-testid={`ready-${i.id}`} className={i.status === "done" ? "font-medium text-vermilion" : i.status === "failed" ? "font-medium" : "text-muted"}>
                    {WORD[i.status]}
                  </span>{" "}
                  · {i.title}
                </p>
                {i.status !== "done" ? <p className="text-xs text-muted">{i.fix}</p> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {state?.detail ? (
        <section className="space-y-2 rounded-lg border border-divider bg-surface p-4 text-sm">
          <h2 className="font-semibold">Prove you run this site</h2>
          {v ? (
            <>
              <p>Publish this line as a text file at the address below, then check.</p>
              <p data-testid="verify-code" className="select-all rounded bg-charcoal p-2 font-mono text-xs">
                {v.code}
              </p>
              <p data-testid="verify-url" className="font-mono text-xs">
                {v.url}
              </p>
              <button type="button" onClick={() => void verify("verify/check")} className="rounded-md border border-divider px-3 py-1.5 hover:border-vermilion">
                Check now
              </button>
              <p data-testid="owner-status">{v.status === "verified" ? "Verified: you run this site." : "Not verified yet."}</p>
            </>
          ) : (
            <button type="button" onClick={() => void verify("verify")} className="rounded-md border border-divider px-3 py-1.5 hover:border-vermilion">
              Get a code
            </button>
          )}
        </section>
      ) : null}

      {state?.detail ? (
        <>
          <ListingPanel siteId={state.detail.site.id} listing={state.detail.listing} verified={v?.status === "verified"} canList={ready?.canList} onChanged={() => void refresh()} />
          <p className="text-sm">
            <Link href={`/app/sites/${state.detail.site.id}`} className="text-vermilion underline underline-offset-4">
              Open {state.detail.site.networkName}
            </Link>{" "}
            to run a live test and see its trust card.
          </p>
        </>
      ) : null}
    </div>
  );
}
