"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { EmbedView as View } from "@/server/embed-headers.js";
import { formFields, collectArgs, type FormField } from "@/lib/agentic/schema-form.js";
import { runRead, runWrite, eventBody, type BridgeClientClass, type ReadResult, type WriteResult } from "@/lib/agentic/embed-run.js";
import { presentResult, labelOf, type PresentedRow } from "@/lib/agentic/present-result.js";
import { bookArgs, togetherLine } from "@/lib/agentic/widget-args.js";
import { missingInputs, bookMode, alertWords, readArgsFor, priceOf, whenOf, type WidgetPart } from "@/lib/agentic/widget-view.js";
import ResultView from "./ResultView";
import { useBridgeClient, useEnvelope } from "./embed-hooks";

const WIDGET_MESSAGES: Record<string, string> = {
  revoked: "This live widget was turned off by the person who made it.",
  paused: "This live widget is paused.",
  withdrawn: "The sites in this widget no longer allow it to be shown here.",
  unavailable: "W3GENT couldn't check with the sites just now. Try again later.",
};
const PART_MESSAGES: Record<string, string> = {
  revoked: "This part was turned off.",
  paused: "This part is paused.",
  withdrawn: "This site no longer allows its live info to be shown here.",
  unavailable: "W3GENT couldn't check with this site just now.",
};
const READ_PROBLEMS: Record<string, string> = {
  not_shared: "This site no longer shares this live info.",
  effect_changed: "This site changed what this does, so nothing was run.",
  bridge_unavailable: "This site couldn't be reached from this page.",
};
const hostOf = (o: string) => {
  try {
    return new URL(o).host;
  } catch {
    return o;
  }
};

type Ctx = {
  Client: BridgeClientClass | null;
  framed: boolean;
  hostNow: () => string | null;
  token: string | null;
  preview: boolean;
  onFacts: (i: number, f: { price: number | null; when: string | null }) => void;
  status: (s: string) => void;
};

// A live widget: each site's card shows its live info; Book opens that site's own window; Alert me
// opens W3GENT's own window to start a watch. `preview` is the maker's live preview: nothing is
// counted, and Book and Alert me wait until it's published.
export default function WidgetView({ view, token, preview = false, client = null }: { view: View; token: string | null; preview?: boolean; client?: BridgeClientClass | null }) {
  const live = view.status === "active" && Array.isArray(view.parts);
  const { framed, env, root, status } = useEnvelope(view.frameAncestors ?? [], live ? "loaded" : view.status);
  const [problem, setProblem] = useState<string | null>(null);
  const loaded = useBridgeClient(live && !client, setProblem);
  const Client = client ?? loaded;
  const [facts, setFacts] = useState<Record<number, { price: number | null; when: string | null }>>({});
  const parts = view.parts ?? [];
  const names = [...new Set(parts.map((p) => p.provider.name))];
  const together = parts.length > 1 ? togetherLine(parts.map((p, i) => ({ name: p.provider.name, price: facts[i]?.price ?? null, when: facts[i]?.when ?? null }))) : null;
  const ctx: Ctx = { Client, framed, hostNow: () => env.current.host, token, preview, onFacts: (i, f) => setFacts((x) => ({ ...x, [i]: f })), status };

  return (
    <div ref={root} className="mx-auto max-w-xl space-y-3 p-4 text-ivory" data-testid="widget-view">
      <header>
        <h1 className="text-lg font-semibold">{view.title || "Live info"}</h1>
      </header>
      {!live ? (
        <p role="alert" className="text-sm">
          {WIDGET_MESSAGES[view.status] ?? WIDGET_MESSAGES.unavailable}
        </p>
      ) : (
        <>
          {problem ? (
            <p role="alert" className="text-sm">
              {problem}
            </p>
          ) : null}
          {parts.map((p, i) => (
            <PartCard key={i} part={p} index={i} ctx={ctx} />
          ))}
          {together ? (
            <p className="rounded-md border border-line px-3 py-2 text-sm font-medium" data-testid="widget-together">
              {together}
            </p>
          ) : null}
        </>
      )}
      {names.length ? <p className="text-xs text-muted">Live from {names.join(" and ")} · via W3GENT</p> : null}
    </div>
  );
}

function PartCard({ part, index, ctx }: { part: WidgetPart; index: number; ctx: Ctx }) {
  const [read, setRead] = useState<ReadResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [writing, setWriting] = useState(false);
  const [wrote, setWrote] = useState<WriteResult | null>(null);
  const [alerting, setAlerting] = useState(false);
  const [alerted, setAlerted] = useState<{ ok: boolean; text: string; manage?: string } | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const active = part.status === "active" && part.read;
  const readArgs = useMemo(() => (active ? readArgsFor(part) : {}), [active, part]);
  const waitingFor = active ? missingInputs(part.read!.capability.inputSchema, readArgs) : [];
  const shown = read?.ok ? presentResult(read.value) : null;
  const selfOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const mode = bookMode(part, { framed: ctx.framed, host: ctx.hostNow(), selfOrigin });
  // What booking needs that neither the read's inputs nor a picked row give: asked here.
  const sampleRow = shown?.table?.rows[0]?.raw ?? null;
  const need: FormField[] = useMemo(() => {
    if (!part.book) return [];
    const { missing } = bookArgs(readArgs, sampleRow, part.book.capability.inputSchema);
    const form = formFields(part.book.capability.inputSchema);
    return form.ok ? form.fields.filter((f) => missing.includes(f.name)) : [];
  }, [part.book, readArgs, sampleRow]);
  const locked = wrote?.outcome === "confirmed" || wrote?.outcome === "unknown";

  const event = (kind: string) => {
    if (ctx.preview || !ctx.token) return Promise.resolve(null);
    return fetch(`/api/embeds/${ctx.token}/events`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...eventBody(kind, ctx.framed), part: index }) }).catch(() => null);
  };

  useEffect(() => {
    if (!ctx.Client || !active || waitingFor.length) return;
    // A card that is replaced (the maker changed an input) stops its read and closes the connection.
    const stop = new AbortController();
    void (async () => {
      const r = await runRead({ bridgeUrl: part.read!.capability.bridgeUrl, actionName: part.read!.capability.actionName, effect: "read", args: readArgs, Client: ctx.Client!, signal: stop.signal });
      if (stop.signal.aborted) return;
      // The reason stays in the console for whoever is looking into it; the card says it plainly.
      if (!r.ok) console.warn(`W3GENT widget: ${part.provider.name} read ${r.reason}`, r.detail ?? "");
      setRead(r);
      if (r.ok) {
        ctx.onFacts(index, { price: priceOf(r.value), when: whenOf(r.value) });
        void event("read_ran");
      }
    })();
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.Client, active, attempt]);

  // In the visitor's click: the site's window opens before anything awaits.
  const book = (row: PresentedRow | null) => {
    if (!ctx.Client || !part.book || writing || locked || ctx.preview) return;
    const got = collectArgs(need, values);
    if (!got.ok) return setErrors(got.errors);
    setErrors({});
    const { args } = bookArgs(readArgs, row?.raw ?? null, part.book.capability.inputSchema);
    setWriting(true);
    setWrote(null);
    void runWrite({ bridgeUrl: part.book.capability.bridgeUrl, actionName: part.book.capability.actionName, args: { ...args, ...got.args }, requestedFrom: ctx.framed ? ctx.hostNow() : null, Client: ctx.Client }).then(async (r) => {
      setWriting(false);
      setWrote(r);
      if (!(r.outcome === "failed" && /pop-ups/i.test(r.detail ?? ""))) {
        await event("write_opened");
        if (r.outcome !== "failed") await event(r.outcome);
      }
      ctx.status(r.outcome);
    });
  };

  // In the visitor's click: W3GENT's own window opens, where they confirm the watch.
  const alertMe = () => {
    if (!ctx.Client || !part.alert || alerting || ctx.preview) return;
    const a = part.alert;
    // The page the widget is on: the host page when embedded, else W3GENT's own link page.
    const host = ctx.framed ? ctx.hostNow() : selfOrigin;
    const client = new ctx.Client(`${selfOrigin}/bridge/action-bridge.html`);
    setAlerting(true);
    void (async () => {
      try {
        await client.connect(true);
        const r = (await client.request("execute", { name: "start_watch", args: { provider: a.provider, actionName: a.actionName, item: a.item, field: a.field, op: a.op, value: a.value, ...(host ? { via: host } : {}) }, requestId: crypto.randomUUID() })) as { ok?: boolean; reason?: string; manage?: string };
        if (r?.ok) {
          setAlerted({ ok: true, text: "W3GENT is watching this for you and will alert you once, even with this page closed.", manage: r.manage });
          void event("alert_started");
        } else setAlerted({ ok: false, text: r?.reason || "No watch was started." });
      } catch (e) {
        setAlerted({ ok: false, text: /pop-ups/i.test(String(e)) ? "Allow pop-ups for this page, then try again." : "No watch was started." });
      } finally {
        client.dispose();
        setAlerting(false);
      }
    })();
  };

  const bookLabel = part.book ? (/reserve/i.test(part.book.capability.actionName) ? "Reserve" : "Book") : "Book";
  const button = "rounded-md bg-vermilion px-3 py-1.5 text-sm font-medium text-charcoal outline-none focus-visible:ring-2 focus-visible:ring-ivory disabled:opacity-60";
  const quiet = "rounded-md border border-line px-3 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ivory disabled:opacity-60";
  const waitText = ctx.preview ? "Works once published" : undefined;

  return (
    <section className="space-y-3 rounded-lg border border-line p-4" aria-label={`${part.provider.name}: ${part.read?.name ?? ""}`} data-testid="widget-part">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{part.read?.name ?? part.provider.name}</h2>
        <span className="text-xs text-muted">
          {part.provider.name} · <span className="text-good">live</span>
        </span>
      </div>
      {!active ? (
        <p className="text-sm">{PART_MESSAGES[part.status] ?? PART_MESSAGES.unavailable}</p>
      ) : waitingFor.length ? (
        <p className="text-sm text-muted">Fill in {waitingFor.join(" and ")} to see it here.</p>
      ) : !read ? (
        <p className="text-sm text-muted">Checking {part.provider.name}…</p>
      ) : !read.ok ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm">{READ_PROBLEMS[read.reason] ?? `${part.provider.name} didn't answer just now.`}</p>
          {read.reason === "bridge_unavailable" || read.reason === "failed" ? (
            <button type="button" className="rounded-md border border-line px-3 py-1.5 text-sm" onClick={() => {
              setRead(null);
              setAttempt((n) => n + 1);
            }}>
              Try again
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {mode === "here" && need.length ? (
            <div className="space-y-2">
              {need.map((f) => (
                <label key={f.name} className="block space-y-1 text-sm">
                  <span>{labelOf(f.name)}</span>
                  {f.kind === "enum" ? (
                    <select className="w-full rounded-md border border-divider bg-surface px-3 py-1.5" value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}>
                      <option value="">—</option>
                      {(f.options ?? []).map((o) => (
                        <option key={o} value={o}>
                          {labelOf(o)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input className="w-full rounded-md border border-divider bg-surface px-3 py-1.5" placeholder={f.description || undefined} maxLength={f.maxLength} value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} aria-invalid={errors[f.name] ? true : undefined} />
                  )}
                  {errors[f.name] ? <span className="block text-xs text-vermilion">{f.required ? `Needed to ${bookLabel.toLowerCase()}.` : errors[f.name]}</span> : null}
                </label>
              ))}
            </div>
          ) : null}
          <ResultView
            shown={shown!}
            action={
              mode === "here" && shown?.table
                ? (row) => (
                    <button type="button" className={button} disabled={!ctx.Client || writing || locked || ctx.preview} title={waitText} onClick={() => book(row)}>
                      {bookLabel}
                    </button>
                  )
                : undefined
            }
          />
          <div className="flex flex-wrap items-center gap-2">
            {mode === "here" && !shown?.table && !shown?.refused ? (
              <button type="button" className={button} disabled={!ctx.Client || writing || locked || ctx.preview} title={waitText} onClick={() => book(null)}>
                {part.book?.name ?? bookLabel}
              </button>
            ) : null}
            {mode === "elsewhere" ? (
              <a className={quiet} href={part.provider.origin} target="_blank" rel="noopener noreferrer">
                {bookLabel} on {part.provider.name}&apos;s own site
              </a>
            ) : null}
            {part.alert ? (
              <button type="button" className={quiet} disabled={!ctx.Client || alerting || Boolean(alerted?.ok) || ctx.preview} title={waitText} onClick={alertMe}>
                {alertWords(part.alert)}
              </button>
            ) : null}
            {ctx.preview && (part.book || part.alert) ? <span className="text-xs text-muted">Buttons work once published.</span> : null}
          </div>
        </>
      )}
      {writing ? <p className="text-sm">Waiting for you to confirm in {part.provider.name}&apos;s window…</p> : null}
      {wrote ? (
        <div role="status" className="text-sm">
          {wrote.outcome === "confirmed" ? (
            <p>
              Confirmed by {part.provider.name}. Your reference: <span className="font-mono">{wrote.reference}</span>
              {wrote.summary ? <span className="block text-xs text-muted">{wrote.summary}</span> : null}
              <span className="block text-xs text-muted">{part.provider.name} keeps the receipt.</span>
            </p>
          ) : null}
          {wrote.outcome === "cancelled" ? <p>Cancelled. Nothing was done.</p> : null}
          {wrote.outcome === "unknown" ? <p>We couldn&apos;t confirm the result. Don&apos;t retry; check with {part.provider.name}.</p> : null}
          {wrote.outcome === "failed" ? <p>{part.provider.name} didn&apos;t confirm it: {wrote.detail}</p> : null}
        </div>
      ) : null}
      {alerted ? (
        <p role="status" className="text-sm">
          {alerted.text}{" "}
          {alerted.manage ? (
            <a className="underline" href={alerted.manage} target="_blank" rel="noopener noreferrer">
              See it on W3GENT
            </a>
          ) : null}
        </p>
      ) : null}
      {mode === "elsewhere" ? <p className="text-xs text-muted">{part.provider.name} allows booking only on {hostOf(part.provider.origin)} and pages it lists.</p> : null}
    </section>
  );
}
