"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { recheck, prefillArgs } from "@/lib/agentic/watch-act.js";
import { formFields, collectArgs } from "@/lib/agentic/schema-form.js";
import { runRead, runWrite, viewerFields, type BridgeClientClass, type WriteResult } from "@/lib/agentic/embed-run.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { fieldWords, nowWords } from "@/lib/app/wait-words.js";
import { isDateField, isTimeField, dayIn, freeTimes, plainHint } from "@/lib/app/slot-fields.js";
import { labelOf } from "@/lib/agentic/present-result.js";
import { driftCheck, type DriftResult } from "@/lib/agentic/drift.js";
import { loadRuntimeModules } from "@/lib/agentic/inspect.js";
import { apiJson, loadWindowedBridgeClient, type Capability } from "@/components/app/reuse";
import { SHOP_LABEL, SHOP_RECEIPT, isShop, shopValue, when, type Watch, type WatchEvent } from "@/components/app/watch";

const INPUT = "mt-1 w-full rounded-md border border-divider bg-charcoal px-3 py-1.5 text-base";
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
// `simple` is the waiting journey's view: one button and plain words; the checks are the same.
const readMark = (k: string) => {
  try {
    return localStorage.getItem(k) !== null;
  } catch {
    return false;
  }
};
const setMark = (k: string, on: boolean) => {
  try {
    if (on) localStorage.setItem(k, "1");
    else localStorage.removeItem(k);
  } catch {}
};

// onPrepare: for a watch started in the chat (no site record), read the provider's actions here;
// it resolves to a problem sentence, or null once the action is ready.
type Props = { watch: Watch; event: WatchEvent; followup: Capability | null; source?: Capability | null; ask: Ask; simple?: boolean; onDone?: (r: WriteResult) => void; onGone?: () => void; onPrepare?: () => Promise<string | null> };

export default function WatchEventAct(props: Props) {
  return isShop(props.watch) ? <ShopEventAct watch={props.watch} event={props.event} /> : <DeclaredEventAct {...props} />;
}

// A shop that published no W3GENT file: W3GENT read the shop's public product data, so the shop's own
// page is the source of truth. No recheck here, no action and no receipt: the visitor finishes there.
function ShopEventAct({ watch: w, event: ev }: { watch: Watch; event: WatchEvent }) {
  const host = hostOf(w.pageUrl ?? w.provider.origin);
  return (
    <div className="space-y-4 text-sm">
      <section className="space-y-2 rounded-lg border border-divider bg-surface p-4">
        <p data-testid="shop-label" className="text-xs font-semibold tracking-wide text-warn uppercase">
          {SHOP_LABEL}
        </p>
        <h1 className="text-lg font-semibold">{w.describe.title}</h1>
        <p data-testid="alert-evidence">
          {w.describe.condition[0].toUpperCase() + w.describe.condition.slice(1)}: it became {shopValue(w, ev.observed)} when W3GENT&apos;s server checked at {when(ev.createdAt)}.
        </p>
        <p className="text-xs text-muted">This shop didn&apos;t declare this data, and a match is not a reservation. Check it on the shop&apos;s own page.</p>
        <p data-testid="shop-receipt" className="text-xs text-muted">
          {SHOP_RECEIPT}
        </p>
        <a data-testid="shop-open" href={w.pageUrl ?? w.provider.origin} target="_blank" rel="noopener noreferrer" className="ws-btn inline-block px-4 py-2">
          Open on {host}
        </a>
      </section>
    </div>
  );
}

function DeclaredEventAct({ watch: w, event: ev, followup, source, ask, simple, onDone, onGone, onPrepare }: Props) {
  const [preparing, setPreparing] = useState(false);
  const [prepareProblem, setPrepareProblem] = useState<string | null>(null);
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
  const prefilled = useMemo<Record<string, string>>(() => {
    if (!followup) return {};
    const p: Record<string, string> = prefillArgs(followup.inputSchema, w);
    // One to start with; the provider's window shows it before anything is done.
    if ((followup.inputSchema as { properties?: Record<string, unknown> }).properties?.quantity) p.quantity = "1";
    return p;
  }, [followup, w]);
  const [values, setValues] = useState<Record<string, string>>(() => prefilled);
  const [elsewhere, setElsewhere] = useState(false);
  // The two-shop view offers the site's own free times for a day (null while reading; "unread" when
  // the site gave no list, so its declared times are shown and its own window decides).
  const dateField = simple ? fields.find(isDateField)?.name : undefined;
  const timeField = simple ? fields.find(isTimeField) : undefined;
  const timeName = timeField?.name;
  const timeOptions = timeField?.options?.join(" ") ?? "";
  const [times, setTimes] = useState<string[] | "unread" | null>(null);
  const [zone, setZone] = useState<string | undefined>(undefined);
  const [picked, setPicked] = useState(false);
  const daysAway = state?.ok && state.trueNow && /^days_(to|until)/i.test(w.field) ? state.value : null;
  const day = dateField ? (picked ? (values[dateField] ?? "") : daysAway === null ? "" : dayIn(daysAway, zone)) : "";
  useEffect(() => {
    if (!dateField || !day) return;
    setValues((v) => (v[dateField] === day ? v : { ...v, [dateField]: day }));
  }, [dateField, day]);
  useEffect(() => {
    if (!dateField || !timeName || !day || !Client) return;
    const props = (source?.inputSchema as { properties?: Record<string, unknown> } | undefined)?.properties;
    if (!source || source.effect !== "read" || !props?.[dateField] || !props[w.itemKey]) return setTimes("unread");
    const stop = new AbortController();
    setTimes(null);
    setValues((v) => ({ ...v, [timeName]: "" }));
    void (async () => {
      if (!(await ask(w.provider.origin, "read its free times"))) return setTimes("unread");
      const r = await runRead({ bridgeUrl: source.bridgeUrl, actionName: source.actionName, effect: "read", args: { [w.itemKey]: w.itemValue, [dateField]: day }, Client, signal: stop.signal });
      if (stop.signal.aborted) return;
      const answer = r.ok ? (r.value as { timezone?: unknown }) : null;
      // The shop's own day, when it isn't the visitor's: the day is worked out again there.
      if (typeof answer?.timezone === "string") setZone(answer.timezone);
      const free = freeTimes(answer, timeOptions.split(" "));
      setTimes(free ?? "unread");
      if (free?.length) setValues((v) => ({ ...v, [timeName]: free[0] }));
    })();
    return () => stop.abort();
  }, [Client, source, ask, day, dateField, timeName, timeOptions, w.itemKey, w.itemValue, w.provider.origin]);
  const locked = elsewhere || result?.outcome === "confirmed" || result?.outcome === "unknown";

  const run = () => {
    setState(null);
    setDrift(null);
    setReviewed(false);
    void recheck(w, { ask }).then(async (r) => {
      setState(r);
      if (r.ok && r.trueNow) setDrift(w.drift ? await driftCheck(w, { ask, loadRuntime: loadRuntimeModules }) : { status: "none" });
    });
  };
  const driftOk = drift !== null && (drift.status === "none" || drift.status === "same" || reviewed);
  useEffect(run, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (followup) void loadWindowedBridgeClient().then((c) => setClient(() => c));
  }, [followup]);

  // The provider's answer comes back to this page only, so leaving while its window is open would lose the
  // receipt and offer the action again. Warn first. The mark set at the click outlives the page: if it is
  // still there once nobody holds the lock, the page went away without an answer, and that is "unknown".
  const mark = "w3gent:acting:" + ev.id;
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);
  useEffect(() => {
    if (!readMark(mark)) return;
    let gone = false;
    setElsewhere(true);
    const settle = async () => {
      if (gone) return;
      if (readMark(mark)) {
        const r = await apiJson("/api/action-attempts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ watchEventId: ev.id, status: "unknown" }) });
        if (r.ok || r.status === 409) setMark(mark, false);
      }
      // What was kept for this alert, whoever kept it; nothing readable still locks it.
      const d = await apiJson(`/api/watches/${encodeURIComponent(w.id)}/events/${encodeURIComponent(ev.id)}`);
      if (gone) return;
      const kept = (d.data?.event as WatchEvent | undefined)?.latestAttempt;
      if (!d.ok) setResult({ outcome: "unknown", detail: "" });
      else if (kept?.status === "confirmed" || kept?.status === "unknown") setResult({ outcome: kept.status, ...(kept.providerReference ? { reference: kept.providerReference } : {}) } as WriteResult);
      setElsewhere(false);
    };
    void (navigator.locks ? navigator.locks.request(mark, settle) : settle());
    return () => {
      gone = true;
    };
  }, [mark, ev.id, w.id]);

  // In the visitor's click: runWrite opens the provider's window before anything awaits.
  const act = () => {
    if (!Client || !followup || busy || locked || !driftOk) return;
    const got = collectArgs(fields, values);
    if (!got.ok) return setErrors(got.errors);
    setErrors({});
    setBusy(true);
    setResult(null);
    setMark(mark, true);
    const done = runWrite({ bridgeUrl: followup.bridgeUrl, actionName: followup.actionName, args: got.args, requestedFrom: null, Client }).then(async (r) => {
      setBusy(false);
      setResult(r);
      onDone?.(r);
      let kept = r.outcome === "failed";
      if (r.outcome !== "failed") {
        const saved = await apiJson("/api/action-attempts", {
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
        kept = saved.ok || saved.status === 409;
      }
      if (kept) setMark(mark, false);
    });
    void navigator.locks?.request(mark, () => done);
  };

  const provider = w.provider.name;
  return (
    <div className="space-y-4 text-sm">
      {simple ? null : (
      <section className="space-y-1 rounded-lg border border-divider bg-surface p-4">
        <h1 className="text-lg font-semibold">{w.describe.title}</h1>
        <p data-testid="alert-evidence">
          {w.field} became {ev.observed} when W3GENT&apos;s server checked at {when(ev.createdAt)} (provider&apos;s update time {when(ev.sourceTime)}).
        </p>
        <p className="text-xs text-muted">A match is not a reservation. W3GENT rechecks now, in your browser, before offering anything.</p>
      </section>
      )}

      <section data-testid="alert-recheck" role="status" className={simple ? "space-y-2" : "space-y-2 rounded-lg border border-divider bg-surface p-4"}>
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
          <>
            <p data-testid="alert-changed">
              This changed since the alert: {fieldWords(w.field)} is now {state.value}.
            </p>
            {onGone ? (
              <button type="button" onClick={onGone} className="ws-btn w-full py-3.5">
                It&apos;s gone again. Keep waiting
              </button>
            ) : null}
          </>
        ) : null}
        {state?.ok && state.trueNow ? (
          <p data-testid="alert-still-true" className={simple ? "text-good" : undefined}>
            {simple ? `Checked again just now: ${nowWords(w.field, state.value)}.` : `Still true now: ${w.field} is ${state.value} (provider's update time ${when(state.sourceTime)}).`}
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
          <section className={simple ? "space-y-3" : "space-y-3 rounded-lg border border-divider bg-surface p-4"}>
            {simple ? null : (
              <>
                <h2 className="font-semibold">
                  {provider}&apos;s <span className="font-mono">{followup.actionName}</span>
                </h2>
                {followup.description ? <p className="text-xs text-muted">{followup.description}</p> : null}
              </>
            )}
            {/* Confirmed in the two-shop view: the receipt takes the form's place. */}
            {simple && result?.outcome === "confirmed" ? null : (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                act();
              }}
            >
              {fields.filter((f) => !simple || !prefilled[f.name]).map((f) => (
                <label key={f.name} className="block text-xs">
                  {simple ? <span className="font-medium">{labelOf(f.name)}</span> : <span className="font-mono">{f.name}</span>}
                  {f.required ? " *" : ""}
                  {(simple ? plainHint(f.description) : f.description) ? <span className="text-muted"> · {f.description}</span> : null}
                  {simple && f.name === timeName ? (
                    <select value={values[f.name] ?? ""} disabled={times === null || times.length === 0} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} className={INPUT}>
                      {times === null ? <option value="">Reading {provider}&apos;s free times…</option> : times.length === 0 ? <option value="">No free times that day. Pick another date.</option> : times === "unread" ? <option value="">Choose a time</option> : null}
                      {(times === "unread" ? (f.options ?? []) : (times ?? [])).map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={simple && f.name === dateField ? "date" : "text"}
                      value={values[f.name] ?? ""}
                      onChange={(e) => {
                        if (f.name === dateField) setPicked(true);
                        setValues({ ...values, [f.name]: e.target.value });
                      }}
                      className={INPUT}
                    />
                  )}
                  {simple && f.name === timeName && zone ? <span className="mt-1 block text-muted">Times in {zone}</span> : null}
                  {errors[f.name] ? <span className="block text-vermilion">{errors[f.name]}</span> : null}
                </label>
              ))}
              <button type="submit" disabled={!Client || busy || locked || !driftOk} className={simple ? "ws-btn w-full py-3.5 text-[15px]" : "rounded-md bg-vermilion px-4 py-2 font-medium text-charcoal disabled:opacity-60"}>
                {simple ? `${/^reserve/.test(followup.actionName) ? "Reserve" : /^book/.test(followup.actionName) ? "Book" : "Continue"} on ${provider}` : `Continue at ${hostOf(w.provider.origin)}`}
              </button>
              <p className="text-xs text-muted">{simple ? "Nothing is reserved yet. " : ""}{provider} opens its own window, where you check it and confirm. W3GENT never sees what you type there.{simple ? " For this demo, any test name and email will do." : ""}</p>
            </form>
            )}
            <div role="status" data-testid="alert-outcome">
              {busy || elsewhere ? <p>Waiting for you to confirm in {provider}&apos;s window…</p> : null}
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
            {!w.siteId && onPrepare && w.followupAction ? (
              <span className="block space-y-2" data-testid="alert-prepare">
                <span className="block">
                  {provider} lets you {/^reserve/.test(w.followupAction) ? "reserve" : /^book/.test(w.followupAction) ? "book" : "act"} from here. {simple ? "W3GENT first reads how, and asks you before it contacts the shop." : "W3GENT first reads its actions, in your browser; you allow each contact."}
                </span>
                <button
                  type="button"
                  disabled={preparing}
                  className="ws-btn px-4 py-2"
                  onClick={async () => {
                    setPreparing(true);
                    setPrepareProblem(null);
                    setPrepareProblem(await onPrepare());
                    setPreparing(false);
                  }}
                >
                  {preparing ? `Reading ${provider}'s actions…` : simple ? `Get ready to ${/^reserve/.test(w.followupAction) ? "reserve" : /^book/.test(w.followupAction) ? "book" : "continue"}` : `Set up ${/^reserve/.test(w.followupAction) ? "Reserve" : /^book/.test(w.followupAction) ? "Book" : "the action"} on ${provider}`}
                </button>
                {prepareProblem ? <span role="alert" className="block text-vermilion">{prepareProblem}</span> : null}
              </span>
            ) : !w.siteId ? (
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
