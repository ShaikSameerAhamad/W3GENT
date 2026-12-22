"use client";
import { useEffect, useMemo, useState } from "react";
import WidgetView from "@/components/embed/WidgetView";
import { readSiteCapabilities, type Ask, type SiteRef } from "@/components/app/CapabilityList";
import { apiJson, loadBridgeClient, type Capability, type Widget } from "@/components/app/reuse";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { labelOf } from "@/lib/agentic/present-result.js";
import { alertWords } from "@/lib/agentic/widget-view.js";
import type { BridgeClientClass } from "@/lib/agentic/embed-run.js";
import { makerFields, readSchemaOf, defaultValues, defaultAlert, partBody, previewPart, type PartState, type WidgetOption } from "@/lib/app/widget-maker.js";
import { WidgetLinks } from "@/components/app/WidgetCard";
import { remembered } from "@/components/app/useConsent";

const DAY = 86400000;
const DAYS = [
  ["today", "Today"],
  ["tomorrow", "Tomorrow"],
  ["in 2 days", "In 2 days"],
];
const hostOf = (o: string) => {
  try {
    return new URL(o).host;
  } catch {
    return o;
  }
};
const input = "w-full rounded-md border border-divider bg-charcoal px-3 py-1.5 text-sm";

type Part = { siteId: string; options: WidgetOption[] | null; error: string | null; chosen: string | null; state: PartState; needsRead?: boolean };
const freshState = (o: WidgetOption): PartState => ({ values: defaultValues(makerFields(readSchemaOf(o))), book: Boolean(o.book), alertOn: false, alert: defaultAlert(o.alert) });

// "Share live info": pick what to show in plain words, set it with lists, choose what visitors may
// do, see the real widget live, publish, copy. The site's own file decides what's on offer.
export default function WidgetMaker({ site, caps, ask, loadCaps, sites, onPublished }: { site: SiteRef; caps: Capability[]; ask: Ask; loadCaps: () => Promise<void>; sites: SiteRef[]; onPublished: () => void }) {
  const [parts, setParts] = useState<Part[]>([{ siteId: site.id, options: null, error: null, chosen: null, state: { values: {}, book: false, alertOn: false, alert: null } }]);
  const [anywhere, setAnywhere] = useState(true);
  const [hosts, setHosts] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<Widget | null>(null);
  const [Client, setClient] = useState<BridgeClientClass | null>(null);

  useEffect(() => {
    void loadBridgeClient().then((c) => setClient(() => c));
  }, []);

  // A site's options; its actions are read first (with the visitor's consent) when they're missing or old.
  // Without an earlier yes for this site, nothing is read until the maker clicks (one consent card).
  const loadOptions = async (index: number, target: SiteRef, known: Capability[] | null, clicked = false) => {
    const stale = !known || !known.length || Date.now() - Date.parse(known[0].readAt) > DAY;
    if (stale && !clicked && !remembered(target.origin) && !known?.length) return setParts((ps) => ps.map((p, i) => (i === index ? { ...p, options: null, error: null, needsRead: true } : p)));
    setParts((ps) => ps.map((p, i) => (i === index ? { ...p, needsRead: false } : p)));
    if (stale && (clicked || remembered(target.origin))) {
      const got = await readSiteCapabilities(target, ask);
      if (got.error && !known?.length) return setParts((ps) => ps.map((p, i) => (i === index ? { ...p, options: [], error: got.error } : p)));
      if (target.id === site.id) void loadCaps();
    }
    const r = await apiJson(`/api/widgets/options?siteId=${target.id}`);
    const options = r.ok ? ((r.data?.options as WidgetOption[]) ?? []) : [];
    setParts((ps) =>
      ps.map((p, i) => {
        if (i !== index) return p;
        const first = options[0];
        return { ...p, options, error: r.ok ? null : reasonSentence(String(r.data?.reason || "backend_unavailable")), chosen: options.length === 1 ? first.capabilityId : null, state: options.length === 1 ? freshState(first) : p.state };
      }),
    );
  };

  useEffect(() => {
    void loadOptions(0, site, caps);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site.id]);

  const update = (index: number, change: Partial<Part>) => setParts((ps) => ps.map((p, i) => (i === index ? { ...p, ...change } : p)));
  const setState = (index: number, change: Partial<PartState>) => setParts((ps) => ps.map((p, i) => (i === index ? { ...p, state: { ...p.state, ...change } } : p)));
  const optionOf = (p: Part) => p.options?.find((o) => o.capabilityId === p.chosen) ?? null;
  const ready = parts.filter((p) => optionOf(p));
  const others = sites.filter((s) => s.id !== site.id);

  const previewView = useMemo(
    () => ({
      kind: "widget" as const,
      status: "active" as const,
      title: title.trim() || `Live from ${ready.map((p) => optionOf(p)!.provider.name).join(" and ")}`,
      providers: ready.map((p) => optionOf(p)!.provider.origin),
      frameAncestors: "*" as const,
      parts: ready.map((p) => previewPart(optionOf(p)!, p.state)),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [parts, title],
  );
  // The preview asks the sites only once the maker stops typing (each change is a new card).
  const [settled, setSettled] = useState(previewView);
  useEffect(() => {
    const t = setTimeout(() => setSettled(previewView), 600);
    return () => clearTimeout(t);
  }, [previewView]);
  const previewKey = JSON.stringify(settled.parts.map((p) => [p.read?.capability.actionName, p.read?.args]));

  const publish = async () => {
    setError(null);
    const origins = anywhere
      ? "*"
      : hosts
          .split(/[\s,]+/)
          .map((h) => h.trim().replace(/\/$/, ""))
          .filter(Boolean);
    setBusy(true);
    const r = await apiJson("/api/widgets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(title.trim() ? { title: title.trim() } : {}), origins, parts: ready.map((p) => partBody(optionOf(p)!, p.state)) }) });
    setBusy(false);
    if (!r.ok) return setError(WIDGET_REASONS[String(r.data?.reason)] ?? reasonSentence(String(r.data?.reason || "backend_unavailable")));
    setMade(r.data!.widget as Widget);
    onPublished();
  };

  if (made)
    return (
      <section className="ws-panel space-y-3 p-5" data-testid="widget-made">
        <h2 className="text-[15px] font-semibold">Your live widget is ready</h2>
        <p className="text-sm text-dim">Send the link, or paste the embed code into any page. It stays live: visitors always see what the site says now.</p>
        <WidgetLinks widget={made} />
        <button type="button" className="rounded-md border border-divider px-3 py-1.5 text-sm hover:border-vermilion" onClick={() => setMade(null)}>
          Make another
        </button>
      </section>
    );

  return (
    <section className="ws-panel space-y-4 p-5" data-testid="widget-maker">
      <div>
        <h2 className="text-[15px] font-semibold">Share live info</h2>
        <p className="text-sm text-dim">Put this site&apos;s live info on any page. Visitors see it, and can book or get an alert where the site allows it.</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          {parts.map((p, index) => (
            <PartEditor
              key={index}
              part={p}
              index={index}
              option={optionOf(p)}
              onChoose={(id) => {
                const o = p.options!.find((x) => x.capabilityId === id)!;
                update(index, { chosen: id, state: freshState(o) });
              }}
              setState={(c) => setState(index, c)}
              onRemove={index ? () => setParts((ps) => ps.filter((_, i) => i !== index)) : undefined}
              onRead={() => {
                const target = index ? sites.find((s) => s.id === p.siteId) : site;
                if (target) void loadOptions(index, target, index ? null : caps, true);
              }}
            />
          ))}
          {parts.length === 1 && optionOf(parts[0]) && others.length ? (
            <label className="block space-y-1 text-sm">
              <span className="text-dim">Add another site (optional)</span>
              <select
                className={input}
                value=""
                onChange={(e) => {
                  const target = others.find((s) => s.id === e.target.value);
                  if (!target) return;
                  setParts((ps) => [...ps, { siteId: target.id, options: null, error: null, chosen: null, state: { values: {}, book: false, alertOn: false, alert: null } }]);
                  void loadOptions(1, target, null);
                }}
              >
                <option value="">Choose a site…</option>
                {others.map((s) => (
                  <option key={s.id} value={s.id}>
                    {hostOf(s.origin)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {ready.length ? (
            <>
              <fieldset className="space-y-1 text-sm">
                <legend className="text-dim">Where it can appear</legend>
                <label className="flex items-center gap-2">
                  <input type="radio" checked={anywhere} onChange={() => setAnywhere(true)} /> Any page
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" checked={!anywhere} onChange={() => setAnywhere(false)} /> Only these sites
                </label>
                {!anywhere ? <textarea className={input} rows={2} placeholder="https://your-blog.example" aria-label="Sites it can appear on" value={hosts} onChange={(e) => setHosts(e.target.value)} /> : null}
              </fieldset>
              <label className="block space-y-1 text-sm">
                <span className="text-dim">Title (optional)</span>
                <input className={input} maxLength={80} placeholder={previewView.title} value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <button type="button" disabled={busy} onClick={() => void publish()} className="rounded-md bg-vermilion px-4 py-2 text-sm font-medium text-charcoal disabled:opacity-60">
                {busy ? "Publishing…" : "Publish widget"}
              </button>
              {error ? (
                <p role="alert" className="text-sm text-vermilion">
                  {error}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
        <div className="space-y-2">
          <p className="text-xs text-dim">Live preview: what visitors will see</p>
          <div className="rounded-lg border border-line bg-charcoal" data-testid="widget-preview">
            {ready.length && Client ? <WidgetView key={previewKey} view={settled} token={null} preview client={Client} /> : <p className="p-4 text-sm text-muted">Pick what to show to see it here.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

const WIDGET_REASONS: Record<string, string> = {
  book_not_allowed: "The site doesn't allow booking on the pages you chose. Untick booking, or choose Any page.",
  alert_not_allowed: "Fill in the item to watch, or untick alerts.",
  origin_not_allowed: "The site doesn't allow its info on one of those pages.",
  same_provider: "Pick two different sites.",
  reuse_not_allowed: "The site no longer allows this to be shared.",
};

function PartEditor({ part, index, option, onChoose, setState, onRemove, onRead }: { part: Part; index: number; option: WidgetOption | null; onChoose: (id: string) => void; setState: (c: Partial<PartState>) => void; onRemove?: () => void; onRead: () => void }) {
  const fields = option ? makerFields(readSchemaOf(option)) : [];
  const v = part.state.values;
  const setValue = (name: string, value: string) => setState({ values: { ...v, [name]: value } });
  const itemKey = option?.alert?.itemKey;
  const alertFields = (option?.alert?.fields ?? []).filter((f) => f.name !== "revision");
  return (
    <div className="space-y-3 rounded-lg border border-line p-4" data-testid={`widget-part-editor-${index}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{option ? option.provider.name : index ? "Another site" : "What to show"}</h3>
        {onRemove ? (
          <button type="button" className="text-xs text-dim underline" onClick={onRemove}>
            Remove
          </button>
        ) : null}
      </div>
      {part.needsRead ? (
        <button type="button" onClick={onRead} className="rounded-md bg-vermilion px-4 py-2 text-sm font-medium text-charcoal">
          Show what this site shares
        </button>
      ) : part.options === null ? (
        <p className="text-sm text-muted">Reading what this site shares…</p>
      ) : null}
      {part.error ? <p className="text-sm">{part.error}</p> : null}
      {part.options && !part.options.length && !part.error ? <p className="text-sm">This site doesn&apos;t share live info others can show.</p> : null}
      {part.options && part.options.length > 1 ? (
        <div className="grid gap-2" role="radiogroup" aria-label="What to show">
          {part.options.map((o) => (
            <button key={o.capabilityId} type="button" role="radio" aria-checked={part.chosen === o.capabilityId} onClick={() => onChoose(o.capabilityId)} className={`rounded-md border p-3 text-left ${part.chosen === o.capabilityId ? "border-vermilion" : "border-divider hover:border-line2"}`}>
              <span className="block text-sm font-medium">{o.name}</span>
              {o.description ? <span className="block text-xs text-dim">{o.description}</span> : null}
            </button>
          ))}
        </div>
      ) : option ? (
        <p className="text-sm">
          <span className="font-medium">{option.name}</span>
          {option.description ? <span className="block text-xs text-dim">{option.description}</span> : null}
        </p>
      ) : null}
      {option
        ? fields.map((f) => (
            <label key={f.name} className="block space-y-1 text-sm">
              <span className="text-dim">{f.label}</span>
              {f.kind === "enum" ? (
                <select className={input} value={v[f.name] ?? ""} onChange={(e) => setValue(f.name, e.target.value)}>
                  {(f.options ?? []).map((o) => (
                    <option key={o} value={o}>
                      {labelOf(o)}
                    </option>
                  ))}
                </select>
              ) : f.kind === "day" ? (
                <span className="flex gap-2">
                  <select className={input} value={DAYS.some(([d]) => d === v[f.name]) ? v[f.name] : "date"} onChange={(e) => setValue(f.name, e.target.value === "date" ? new Date(Date.now() + DAY).toISOString().slice(0, 10) : e.target.value)} aria-label={f.label}>
                    {DAYS.map(([d, w]) => (
                      <option key={d} value={d}>
                        {w}
                      </option>
                    ))}
                    <option value="date">Pick a date</option>
                  </select>
                  {!DAYS.some(([d]) => d === v[f.name]) ? <input type="date" className={input} value={v[f.name] ?? ""} onChange={(e) => setValue(f.name, e.target.value)} aria-label={`${f.label} date`} /> : null}
                </span>
              ) : f.kind === "boolean" ? (
                <select className={input} value={v[f.name] ?? ""} onChange={(e) => setValue(f.name, e.target.value)}>
                  <option value="">—</option>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              ) : (
                <input className={input} inputMode={f.kind === "text" ? undefined : "numeric"} min={f.min} max={f.max} maxLength={f.maxLength} placeholder={f.description || undefined} value={v[f.name] ?? ""} onChange={(e) => setValue(f.name, e.target.value)} />
              )}
            </label>
          ))
        : null}
      {option && (option.book || option.alert) ? (
        <fieldset className="space-y-2 text-sm">
          <legend className="text-dim">Let visitors…</legend>
          {option.book ? (
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={part.state.book} onChange={(e) => setState({ book: e.target.checked })} />
              <span>
                {option.book.name}
                <span className="block text-xs text-dim">In {option.provider.name}&apos;s own window. Works on the link{Array.isArray(option.book.origins) && option.book.origins.length ? ` and on ${option.book.origins.map(hostOf).join(", ")}` : ""}.</span>
              </span>
            </label>
          ) : null}
          {option.alert && part.state.alert ? (
            <div className="space-y-1">
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={part.state.alertOn} onChange={(e) => setState({ alertOn: e.target.checked })} />
                <span>
                  Get an alert: &quot;{alertWords(part.state.alert)}&quot;
                  <span className="block text-xs text-dim">W3GENT checks for them, even with the page closed, and alerts them once.</span>
                </span>
              </label>
              {part.state.alertOn && /days/i.test(part.state.alert.field) ? (
                <label className="ml-6 flex items-center gap-2 text-xs">
                  Within
                  <select className="rounded-md border border-divider bg-charcoal px-2 py-1" value={part.state.alert.value} onChange={(e) => setState({ alert: { ...part.state.alert!, value: Number(e.target.value) } })}>
                    {[0, 1, 2, 3, 5, 7].map((n) => (
                      <option key={n} value={n}>
                        {n === 0 ? "today" : `${n} ${n === 1 ? "day" : "days"}`}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {part.state.alertOn && alertFields.length > 1 && !/stock|days/i.test(part.state.alert.field) ? (
                <select className="ml-6 rounded-md border border-divider bg-charcoal px-2 py-1 text-xs" value={part.state.alert.field} onChange={(e) => setState({ alert: { ...part.state.alert!, field: e.target.value } })}>
                  {alertFields.map((f) => (
                    <option key={f.name} value={f.name}>
                      {labelOf(f.name)}
                    </option>
                  ))}
                </select>
              ) : null}
              {part.state.alertOn && itemKey && !v[itemKey] ? <p className="ml-6 text-xs text-vermilion">Fill in {labelOf(itemKey).toLowerCase()} to choose what to watch.</p> : null}
            </div>
          ) : null}
        </fieldset>
      ) : null}
    </div>
  );
}
