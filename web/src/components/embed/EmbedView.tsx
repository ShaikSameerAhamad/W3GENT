"use client";
import { useEffect, useMemo, useState } from "react";
import type { EmbedView as View } from "@/server/embed-headers.js";
import { formFields, collectArgs, type FormField } from "@/lib/agentic/schema-form.js";
import { runRead, runWrite, viewerFields, eventBody, type WriteResult } from "@/lib/agentic/embed-run.js";
import { presentResult, type Presented } from "@/lib/agentic/present-result.js";
import ResultView from "./ResultView";
import { useBridgeClient, useEnvelope } from "./embed-hooks";
import { labelOf } from "@/lib/agentic/present-result.js";
import { resolveDays } from "@/lib/agentic/widget-args.js";

// Exact copy (plan Global Constraints).
const MESSAGES: Record<string, string> = {
  revoked: "This capability link was revoked.",
  paused: "This capability link is paused.",
  withdrawn: "The provider no longer allows this capability to be reused here.",
  unavailable: "W3GENT couldn't check the provider's declaration just now, so this capability is off. Try again later.",
  not_found: "This capability link doesn't exist or was removed.",
};
const READ_PROBLEMS: Record<string, string> = {
  not_shared: "The provider's site no longer shares this action, so nothing was run.",
  effect_changed: "The provider changed what this action does, so nothing was run.",
  bridge_unavailable: "The provider's site couldn't be reached from this page.",
};
const hostOf = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
};
const effectWord = (e: string) => (e === "read" ? "Reads data" : e === "irreversible" ? "Makes a change you can't undo (confirmed at the provider)" : "Makes a change (confirmed at the provider)");

export default function EmbedView({ view, token }: { view: View; token: string }) {
  const active = view.status === "active" && view.capability && view.provider;
  const { framed, env, root, status } = useEnvelope(view.frameAncestors ?? [], active ? "loaded" : view.status);
  const [rows, setRows] = useState<Presented | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const Client = useBridgeClient(Boolean(active), setProblem);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<WriteResult | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const form = useMemo(() => (active ? formFields(view.capability!.inputSchema) : { ok: false as const, reason: "unsupported_schema" as const }), [active, view.capability]);
  const fields: FormField[] = form.ok ? viewerFields(form.fields) : [];
  // After a confirmed or unknown write, this page offers no second attempt: an unknown outcome
  // must be checked with the provider, never retried.
  const writeLocked = result?.outcome === "confirmed" || result?.outcome === "unknown";
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(view.args ?? {}).map(([k, v]) => [k, v == null ? "" : String(v)])));
  const isWrite = active && view.capability!.effect !== "read";
  const providerName = view.provider?.name ?? "the provider";
  const providerHost = view.provider ? hostOf(view.provider.origin) : "";

  const read = async () => {
    if (!Client || !active) return;
    const got = collectArgs(fields, values);
    if (!got.ok) return setErrors(got.errors);
    setErrors({});
    setBusy(true);
    setProblem(null);
    const r = await runRead({ bridgeUrl: view.capability!.bridgeUrl, actionName: view.capability!.actionName, effect: view.capability!.effect, args: resolveDays(got.args, view.capability!.inputSchema), Client });
    setBusy(false);
    if (r.ok) {
      setRows(presentResult(r.value));
      // One run of the provider's read through W3GENT: a call the site's owner sees (design 7.15).
      void event("read_ran");
    }
    else setProblem(READ_PROBLEMS[r.reason] ?? `${providerName} didn't answer: ${r.detail}`);
  };

  // A read runs once on load with the share's preset inputs.
  useEffect(() => {
    if (Client && active && !isWrite && form.ok) void read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Client]);

  const event = (kind: string) =>
    fetch(`/api/embeds/${token}/events`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(eventBody(kind, framed)) }).catch(() => null);

  // Called in the viewer's click: runWrite opens the provider's window before anything awaits.
  const write = () => {
    if (!Client || !active || busy || writeLocked) return;
    const got = collectArgs(fields, values);
    if (!got.ok) return setErrors(got.errors);
    setErrors({});
    setBusy(true);
    setResult(null);
    const running = runWrite({ bridgeUrl: view.capability!.bridgeUrl, actionName: view.capability!.actionName, args: got.args, requestedFrom: framed ? env.current.host : null, Client });
    void running.then(async (r) => {
      setBusy(false);
      setResult(r);
      const blocked = r.outcome === "failed" && /pop-ups/i.test(r.detail ?? "");
      if (!blocked) {
        await event("write_opened");
        if (r.outcome !== "failed") await event(r.outcome);
      }
      status(r.outcome);
      // Full-page, in the viewer's own browser: keep the outcome in their own workspace.
      if (!framed && r.outcome !== "failed") {
        await fetch("/api/action-attempts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ shareToken: token, status: r.outcome, ...(r.reference ? { providerReference: r.reference } : {}), ...(r.summary ? { summary: r.summary } : {}), ...(r.verifyUrl ? { verifyUrl: r.verifyUrl } : {}) }),
        }).catch(() => null);
      }
    });
  };

  return (
    <div ref={root} className="mx-auto max-w-xl space-y-4 p-4 text-ivory">
      <header className="space-y-1">
        <p className="font-mono text-xs text-muted">
          {view.provider ? (
            <>
              {providerName} · {providerHost} · via W3GENT
            </>
          ) : (
            "W3GENT"
          )}
        </p>
        {active ? <h1 className="text-lg font-semibold">{view.capability!.description || labelOf(view.capability!.actionName)}</h1> : null}
      </header>

      {!active ? (
        <p role="alert" className="text-sm">
          {MESSAGES[view.status] ?? MESSAGES.unavailable}
        </p>
      ) : !form.ok ? (
        <p role="alert" className="text-sm">This capability needs inputs W3GENT can&apos;t show yet.</p>
      ) : (
        <>
          <p className="text-xs text-muted">{effectWord(view.capability!.effect)}</p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (isWrite) write();
              else void read();
            }}
          >
            {fields.map((f) => (
              <label key={f.name} className="block space-y-1 text-sm">
                <span>
                  {labelOf(f.name)}
                  {f.required ? " *" : ""}
                  {f.description ? <span className="block text-xs text-muted">{f.description}</span> : null}
                </span>
                {f.kind === "enum" || f.kind === "boolean" ? (
                  <select
                    className="w-full rounded-md border border-divider bg-surface px-3 py-2"
                    value={values[f.name] ?? ""}
                    onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                    aria-invalid={errors[f.name] ? true : undefined}
                  >
                    <option value="">—</option>
                    {(f.kind === "enum" ? f.options ?? [] : ["true", "false"]).map((o) => (
                      <option key={o} value={o}>
                        {f.kind === "boolean" ? (o === "true" ? "Yes" : "No") : o}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="w-full rounded-md border border-divider bg-surface px-3 py-2"
                    inputMode={f.kind === "text" ? undefined : "decimal"}
                    maxLength={f.maxLength}
                    value={values[f.name] ?? ""}
                    onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                    aria-invalid={errors[f.name] ? true : undefined}
                  />
                )}
                {errors[f.name] ? <span className="block text-xs text-vermilion">{errors[f.name]}</span> : null}
              </label>
            ))}
            <button
              type="submit"
              disabled={!Client || busy || (isWrite && writeLocked)}
              className="rounded-md bg-vermilion px-4 py-2 text-sm font-medium text-charcoal outline-none focus-visible:ring-2 focus-visible:ring-ivory disabled:opacity-60"
            >
              {isWrite ? `Continue at ${providerHost}` : busy ? "Reading…" : "Refresh"}
            </button>
          </form>

          {problem ? (
            <p role="alert" className="text-sm">
              {problem}
            </p>
          ) : null}

          {!isWrite && rows ? (
            <section aria-label="Result" className="space-y-2">
              <ResultView shown={rows} />
              <p className="text-xs text-muted">Live data from {providerName}, read from its own site through W3GENT.</p>
            </section>
          ) : null}

          {isWrite ? (
            <div role="status" className="text-sm">
              {busy ? <p>Waiting for you to confirm in {providerName}&apos;s window…</p> : null}
              {result?.outcome === "confirmed" ? (
                <p>
                  Confirmed by {providerName}. Your reference: <span className="font-mono">{result.reference}</span>
                  {result.summary ? <span className="block text-xs text-muted">{result.summary}</span> : null}
                  <span className="block text-xs text-muted">{providerName} keeps the receipt. This page shows the reference only until you leave it.</span>
                </p>
              ) : null}
              {result?.outcome === "cancelled" ? <p>Cancelled. Nothing was done.</p> : null}
              {result?.outcome === "unknown" ? <p>We couldn&apos;t confirm the result. Don&apos;t retry; check with {providerName}.</p> : null}
              {result?.outcome === "failed" ? <p>{providerName} didn&apos;t confirm it: {result.detail}</p> : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
