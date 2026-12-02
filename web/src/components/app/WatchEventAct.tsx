"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { recheck, prefillArgs } from "@/lib/agentic/watch-act.js";
import { formFields, collectArgs } from "@/lib/agentic/schema-form.js";
import { runWrite, viewerFields, type BridgeClientClass, type WriteResult } from "@/lib/agentic/embed-run.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { driftCheck, type DriftResult } from "@/lib/agentic/drift.js";
import { loadRuntimeModules } from "@/lib/agentic/inspect.js";
import { apiJson, loadWindowedBridgeClient, type Capability } from "@/components/app/reuse";
import { when, type Watch, type WatchEvent } from "@/components/app/watch";

type Ask = (origin: string, purpose: string) => Promise<boolean>;
const hostOf = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
};
const RECHECK_PROBLEMS: Record<string, string> = {
  consent_denied: "Nothing was sent to the provider, so W3GENT can't recheck and offers nothing.",
  feed_unavailable: "The provider's feed couldn't be read right now, so nothing is offered. Try again in a moment.",
  invalid_feed: "The provider's feed isn't valid any more, so nothing is offered.",
  item_not_found: "The item is no longer in the provider's feed, so nothing is offered.",
  field_missing: "The item no longer has that number, so nothing is offered.",
};

// A watch alert: the evidence, a fresh recheck in this browser, and only then the provider's own
// follow-up action in the provider's own window. The outcome is kept in this workspace; a lost
// answer is "unknown" and this page offers no second attempt.
export default function WatchEventAct({ watch: w, event: ev, followup, ask }: { watch: Watch; event: WatchEvent; followup: Capability | null; ask: Ask }) {
  const [state, setState] = useState<{ ok: true; value: number; trueNow: boolean; sourceTime: string | null; revision: string | null } | { ok: false; reason: string } | null>(null);
  // Drift Guard: the provider's files against the watch's fingerprints (null while it checks).
  const [drift, setDrift] = useState<DriftResult | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [Client, setClient] = useState<BridgeClientClass | null>(null);
  const [busy, setBusy] = useState(false);
  // An earlier visit's confirmed or unknown outcome stays in force after a reload or a second click.
  const [result, setResult] = useState<WriteResult | null>(() => {
    const a = ev.latestAttempt;
    return a && (a.status === "confirmed" || a.status === "unknown") ? { outcome: a.status, ...(a.providerReference ? { reference: a.providerReference } : {}) } : null;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const form = useMemo(() => (followup ? formFields(followup.inputSchema) : null), [followup]);
  const fields = form?.ok ? viewerFields(form.fields) : [];
  const [values, setValues] = useState<Record<string, string>>(() => (followup ? prefillArgs(followup.inputSchema, w) : {}));
  const locked = result?.outcome === "confirmed" || result?.outcome === "unknown";

  const run = () => {
    setState(null);
    setDrift(null);
    setReviewed(false);
    void recheck(w, { ask }).then(async (r) => {
      setState(r);
      if (r.ok && r.trueNow) setDrift(w.drift ? await driftCheck(w, { ask, runtime: await loadRuntimeModules() }) : { status: "none" });
    });
  };
  const driftOk = drift !== null && (drift.status === "none" || drift.status === "same" || reviewed);
  useEffect(run, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (followup) void loadWindowedBridgeClient().then((c) => setClient(() => c));
  }, [followup]);

  // In the visitor's click: runWrite opens the provider's window before anything awaits.
  const act = () => {
    if (!Client || !followup || busy || locked || !driftOk) return;
    const got = collectArgs(fields, values);
    if (!got.ok) return setErrors(got.errors);
    setErrors({});
    setBusy(true);
    setResult(null);
    void runWrite({ bridgeUrl: followup.bridgeUrl, actionName: followup.actionName, args: got.args, requestedFrom: null, Client }).then(async (r) => {
      setBusy(false);
      setResult(r);
      if (r.outcome !== "failed") {
        await apiJson("/api/action-attempts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            watchEventId: ev.id,
            status: r.outcome,
            ...(r.reference ? { providerReference: r.reference } : {}),
            ...(r.summary ? { summary: r.summary } : {}),
            ...(r.verifyUrl ? { verifyUrl: r.verifyUrl } : {}),
            // Receipt evidence (design 7.15): what was true when the visitor confirmed.
            evidence: {
              value: state?.ok ? state.value : null,
              revision: state?.ok ? (state.revision?.slice(0, 100) ?? null) : null,
              sourceTime: state?.ok ? (state.sourceTime?.slice(0, 100) ?? null) : null,
              declarationHash: drift && "declarationHash" in drift ? drift.declarationHash : null,
            },
          }),
        });
      }
    });
  };

  const provider = w.provider.name;
  return (
    <div className="space-y-4 text-sm">
      <section className="space-y-1 rounded-lg border border-divider bg-surface p-4">
        <h1 className="text-lg font-semibold">{w.describe.title}</h1>
        <p data-testid="alert-evidence">
          {w.field} became {ev.observed} when W3GENT&apos;s server checked at {when(ev.createdAt)} (provider&apos;s update time {when(ev.sourceTime)}).
        </p>
        <p className="text-xs text-muted">A match is not a reservation. W3GENT rechecks now, in your browser, before offering anything.</p>
      </section>

      <section data-testid="alert-recheck" role="status" className="space-y-2 rounded-lg border border-divider bg-surface p-4">
        {!state ? <p>Rechecking {provider}&apos;s feed…</p> : null}
        {state && !state.ok ? (
          <>
            <p>{RECHECK_PROBLEMS[state.reason] ?? reasonSentence(state.reason)}</p>
            <button type="button" onClick={run} className="rounded-md border border-divider px-3 py-1 hover:border-vermilion">
              Recheck again
            </button>
          </>
        ) : null}
        {state?.ok && !state.trueNow ? (
          <p data-testid="alert-changed">
            This changed since the alert: {w.field} is now {state.value}.
          </p>
        ) : null}
        {state?.ok && state.trueNow ? (
          <p data-testid="alert-still-true">
            Still true now: {w.field} is {state.value} (provider&apos;s update time {when(state.sourceTime)}).
          </p>
        ) : null}
      </section>

      {state?.ok && state.trueNow && drift && (drift.status === "changed" || drift.status === "unavailable") ? (
        <section data-testid="drift-review" className="space-y-2 rounded-lg border border-warn/30 bg-warn/[0.06] p-4">
          <h2 className="font-semibold">
            {drift.status === "changed" ? `${drift.lines.length} ${drift.lines.length === 1 ? "thing" : "things"} changed on this site since you set this watch` : "W3GENT couldn't compare this site's files right now."}
          </h2>
          {drift.status === "changed" ? (
            <ul className="space-y-0.5 font-mono text-xs break-all">
              {drift.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          ) : null}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
            I&apos;ve reviewed these changes
          </label>
        </section>
      ) : null}

      {state?.ok && state.trueNow ? (
        followup && form?.ok ? (
          <section className="space-y-3 rounded-lg border border-divider bg-surface p-4">
            <h2 className="font-semibold">
              {provider}&apos;s <span className="font-mono">{followup.actionName}</span>
            </h2>
            {followup.description ? <p className="text-xs text-muted">{followup.description}</p> : null}
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                act();
              }}
            >
              {fields.map((f) => (
                <label key={f.name} className="block text-xs">
                  <span className="font-mono">{f.name}</span>
                  {f.required ? " *" : ""}
                  {f.description ? <span className="text-muted"> · {f.description}</span> : null}
                  <input value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} className="mt-1 w-full rounded-md border border-divider bg-charcoal px-3 py-1.5" />
                  {errors[f.name] ? <span className="block text-vermilion">{errors[f.name]}</span> : null}
                </label>
              ))}
              <button type="submit" disabled={!Client || busy || locked || !driftOk} className="rounded-md bg-vermilion px-4 py-2 font-medium text-charcoal disabled:opacity-60">
                Continue at {hostOf(w.provider.origin)}
              </button>
              <p className="text-xs text-muted">{provider} opens its own window, where you check it and confirm. W3GENT never sees what you type there.</p>
            </form>
            <div role="status" data-testid="alert-outcome">
              {busy ? <p>Waiting for you to confirm in {provider}&apos;s window…</p> : null}
              {result?.outcome === "confirmed" ? (
                <p>
                  Confirmed by {provider}. Your reference: <span className="font-mono">{result.reference}</span>
                  {result.summary ? <span className="block text-xs text-muted">{result.summary}</span> : null}
                  <span className="block text-xs text-muted">{provider} keeps the receipt.</span>
                </p>
              ) : null}
              {result?.outcome === "cancelled" ? <p>Cancelled. Nothing was done.</p> : null}
              {result?.outcome === "unknown" ? <p>We couldn&apos;t confirm the result. Don&apos;t retry; check with {provider}.</p> : null}
              {result?.outcome === "failed" ? <p>{provider} didn&apos;t confirm it: {result.detail}</p> : null}
            </div>
          </section>
        ) : (
          <p className="text-sm" data-testid={w.siteId ? undefined : "alert-unlinked"}>
            {!w.siteId ? (
              <>
                To act, open{" "}
                <a href={w.provider.origin} target="_blank" rel="noopener" className="underline">
                  {provider}
                </a>
                , or add {provider} on{" "}
                <Link href="/app/discover" className="underline">
                  Discover
                </Link>{" "}
                and read its capabilities to act from here.
              </>
            ) : w.followupAction ? (
              <>
                To act, read {provider}&apos;s actions first on its <Link href={`/app/s/${w.siteId}/actions`} className="underline">Actions &amp; kit</Link> page, then come back to this alert.
              </>
            ) : (
              `${provider} declares no follow-up action for this feed.`
            )}
          </p>
        )
      ) : null}
    </div>
  );
}
