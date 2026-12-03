"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { EmbedView as View } from "@/server/embed-headers.js";
import { formFields, collectArgs, type FormField } from "@/lib/agentic/schema-form.js";
import { runRead, runWrite, viewerFields, eventBody, type BridgeClientClass, type ResultRow, type WriteResult } from "@/lib/agentic/embed-run.js";
import { acceptHello, guessHost, post } from "@/lib/agentic/embed-envelope.js";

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

type Envelope = { host: string | null; nonce: string | null };

export default function EmbedView({ view, token }: { view: View; token: string }) {
  const active = view.status === "active" && view.capability && view.provider;
  const framed = typeof window !== "undefined" && window.top !== window;
  const allowed = view.frameAncestors ?? [];
  const env = useRef<Envelope>({ host: null, nonce: null });
  const root = useRef<HTMLDivElement>(null);
  const [Client, setClient] = useState<BridgeClientClass | null>(null);
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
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

  const status = (s: string) => {
    const e = env.current;
    if (framed && e.host && e.nonce) post(window.parent, e.host, "status", e.nonce, { status: s });
  };

  // The host page's snippet says hello; until then the embed announces it is ready (no data).
  useEffect(() => {
    if (!framed) return;
    const allowLoopback = /^(127\.0\.0\.1|localhost)$/.test(window.location.hostname);
    env.current.host = guessHost(window.location as unknown as { ancestorOrigins?: ArrayLike<string> }, allowed, { allowLoopback });
    const onMessage = (event: MessageEvent) => {
      const host = acceptHello(event, { parent: window.parent, allowed, allowLoopback });
      if (!host) return;
      env.current = { host, nonce: event.data.nonce };
      post(window.parent, host, "status", event.data.nonce, { status: active ? "loaded" : view.status });
      if (root.current) post(window.parent, host, "resize", event.data.nonce, { height: root.current.scrollHeight });
    };
    window.addEventListener("message", onMessage);
    let tries = 0;
    const timer = setInterval(() => {
      if (env.current.nonce || ++tries > 40) return clearInterval(timer);
      post(window.parent, "*", "ready", "");
    }, 250);
    post(window.parent, "*", "ready", "");
    return () => {
      clearInterval(timer);
      window.removeEventListener("message", onMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Height follows the content.
  useEffect(() => {
    if (!framed || !root.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const e = env.current;
      if (e.host && e.nonce && root.current) post(window.parent, e.host, "resize", e.nonce, { height: root.current.scrollHeight + 2 });
    });
    ro.observe(root.current);
    return () => ro.disconnect();
  }, [framed]);

  // The runtime's bridge client, loaded up front so a write's window opens inside the click.
  useEffect(() => {
    if (!active) return;
    void (async () => {
      try {
        const mod = await import(/* webpackIgnore: true */ "/runtime/action-transport.js" as string);
        mod.setActionWindowPrompt(({ url }: { url: string }) => {
          const popup = window.open(url, "_blank", "popup,width=700,height=650");
          return popup ? Promise.resolve(popup) : Promise.reject(new Error("Allow pop-ups for this page, then try again."));
        });
        setClient(() => mod.ActionBridgeClient as BridgeClientClass);
      } catch {
        setProblem("This embed couldn't load its runtime.");
      }
    })();
  }, [active]);

  const read = async () => {
    if (!Client || !active) return;
    const got = collectArgs(fields, values);
    if (!got.ok) return setErrors(got.errors);
    setErrors({});
    setBusy(true);
    setProblem(null);
    const r = await runRead({ bridgeUrl: view.capability!.bridgeUrl, actionName: view.capability!.actionName, effect: view.capability!.effect, args: got.args, Client });
    setBusy(false);
    if (r.ok) {
      setRows(r.rows);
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
              {providerName} · <span className="break-all">{view.provider.origin}</span> · via W3GENT
            </>
          ) : (
            "W3GENT"
          )}
        </p>
        {active ? <h1 className="text-lg font-semibold">{view.capability!.description || view.capability!.actionName}</h1> : null}
      </header>

      {!active ? (
        <p role="alert" className="text-sm">
          {MESSAGES[view.status] ?? MESSAGES.unavailable}
        </p>
      ) : !form.ok ? (
        <p role="alert" className="text-sm">This capability needs inputs W3GENT can&apos;t show yet.</p>
      ) : (
        <>
          <p className="text-xs text-muted">
            <span className="font-mono">{view.capability!.actionName}</span> · {effectWord(view.capability!.effect)}
          </p>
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
                  {f.name}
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
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                {rows.map((r) => (
                  <div key={r.label} className="contents">
                    <dt className="font-mono text-xs text-muted">{r.label}</dt>
                    <dd className="break-words">{r.value}</dd>
                  </div>
                ))}
              </dl>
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
