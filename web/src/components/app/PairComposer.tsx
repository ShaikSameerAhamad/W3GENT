"use client";
import { useEffect, useState } from "react";
import { previewFeed, type WatchDecl } from "@/lib/agentic/watch-preview.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { apiJson, type Capability } from "@/components/app/reuse";
import { CADENCE_WORDS, OP_SYMBOLS } from "@/components/app/watch";

type Ask = (origin: string, purpose: string) => Promise<boolean>;
type Side = { capabilityId: string; itemValue: string; field: string; op: string; value: string };
const empty: Side = { capabilityId: "", itemValue: "", field: "", op: "gt", value: "0" };
const CADENCES = [60, 300, 900, 3600];
const box = "w-full rounded-md border border-divider bg-charcoal px-2 py-1.5";
const declOf = (c: Capability | undefined) => c?.watch as unknown as WatchDecl | undefined;

// One side of a pair: which site, which item, which number.
function SidePicker({ label, caps, side, ask, onChange }: { label: string; caps: Capability[]; side: Side; ask: Ask; onChange: (s: Side) => void }) {
  const cap = caps.find((c) => c.id === side.capabilityId);
  const decl = declOf(cap);
  const numeric = (decl?.safe_fields || []).filter((f) => f.type === "integer" || f.type === "number");
  const [items, setItems] = useState<{ key: string; values: Record<string, number | string | boolean> }[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    setItems(null);
    setProblem(null);
    if (!decl) return;
    let stale = false;
    void previewFeed(decl, { ask }).then((r) => {
      if (stale) return;
      if (!r.ok) return setProblem("This site's items couldn't be shown. Type the item yourself.");
      setItems(r.items);
      onChange({ ...side, itemValue: r.items[0]?.key ?? "" });
    });
    return () => {
      stale = true;
    };
  }, [side.capabilityId]); // eslint-disable-line react-hooks/exhaustive-deps

  const item = items?.find((i) => i.key === side.itemValue);
  return (
    <fieldset className="space-y-2 rounded-md border border-divider p-3">
      <legend className="px-1 font-semibold">{label}</legend>
      <select aria-label={`${label}: site`} className={box} value={side.capabilityId} onChange={(e) => onChange({ ...empty, capabilityId: e.target.value, field: (declOf(caps.find((c) => c.id === e.target.value))?.safe_fields || []).find((f) => f.type !== "string")?.name ?? "" })}>
        <option value="">Choose a site</option>
        {caps.map((c) => (
          <option key={c.id} value={c.id}>
            {c.providerName} · {c.actionName}
          </option>
        ))}
      </select>
      {cap ? (
        <>
          {items?.length ? (
            <select aria-label={`${label}: item`} className={box} value={side.itemValue} onChange={(e) => onChange({ ...side, itemValue: e.target.value })}>
              {items.map((i) => (
                <option key={i.key}>{i.key}</option>
              ))}
            </select>
          ) : (
            <input aria-label={`${label}: item`} placeholder="Item" className={box} value={side.itemValue} onChange={(e) => onChange({ ...side, itemValue: e.target.value })} />
          )}
          <div className="flex gap-2">
            <select aria-label={`${label}: number`} className={box} value={side.field} onChange={(e) => onChange({ ...side, field: e.target.value })}>
              {numeric.map((f) => (
                <option key={f.name}>{f.name}</option>
              ))}
            </select>
            <select aria-label={`${label}: comparison`} className={box + " !w-20"} value={side.op} onChange={(e) => onChange({ ...side, op: e.target.value })}>
              {Object.entries(OP_SYMBOLS).map(([op, s]) => (
                <option key={op} value={op}>
                  {s}
                </option>
              ))}
            </select>
            <input aria-label={`${label}: value`} inputMode="decimal" className={box + " !w-24"} value={side.value} onChange={(e) => onChange({ ...side, value: e.target.value })} />
          </div>
          {item ? (
            <p className="text-xs text-muted">
              Now:{" "}
              {Object.entries(item.values)
                .map(([k, v]) => `${k} ${v}`)
                .join(", ")}
            </p>
          ) : null}
        </>
      ) : null}
      {problem ? <p className="text-xs text-muted">{problem}</p> : null}
    </fieldset>
  );
}

// "Watch two things together" (differentiator 4): one alert only when both are true.
export default function PairComposer({ caps, ask, onActivated }: { caps: Capability[]; ask: Ask; onActivated: () => void }) {
  const [a, setA] = useState<Side>(empty);
  const [b, setB] = useState<Side>(empty);
  const [cadence, setCadence] = useState(300);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const providers = (s: Side) => caps.find((c) => c.id === s.capabilityId)?.providerName;
  const min = Math.max(60, ...[a, b].map((s) => Number(declOf(caps.find((c) => c.id === s.capabilityId))?.min_poll_interval_seconds || 60)));
  const cadences = CADENCES.filter((c) => c >= min);
  const every = cadences.includes(cadence) ? cadence : cadences[0];
  const ready = (s: Side) => s.capabilityId && s.itemValue && s.field && s.value.trim() !== "" && Number.isFinite(Number(s.value));
  const same = a.capabilityId && b.capabilityId && providers(a) === providers(b);

  const create = async () => {
    setBusy(true);
    setProblem(null);
    const send = (s: Side) => ({ ...s, value: Number(s.value) });
    const r = await apiJson("/api/watch-pairs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cadence: every, a: send(a), b: send(b) }) });
    setBusy(false);
    if (!r.ok) return setProblem(r.data?.reason === "same_provider" ? "Pick two different sites." : reasonSentence(String(r.data?.reason || "backend_unavailable")));
    setA(empty);
    setB(empty);
    onActivated();
  };

  return (
    <div data-testid="pair-composer" className="space-y-3 text-sm">
      <p className="text-muted">One alert, only when both are true at the same time. Then a two-step plan, each step confirmed in that site&apos;s own window. Nothing is reserved for you.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <SidePicker label="First" caps={caps} side={a} ask={ask} onChange={setA} />
        <SidePicker label="And" caps={caps} side={b} ask={ask} onChange={setB} />
      </div>
      {same ? <p className="text-vermilion">Pick two different sites.</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          <span className="text-muted">Check</span>
          <select className={box + " !w-auto"} value={every} onChange={(e) => setCadence(Number(e.target.value))}>
            {cadences.map((c) => (
              <option key={c} value={c}>
                {CADENCE_WORDS[c]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" disabled={busy || !ready(a) || !ready(b) || Boolean(same)} onClick={() => void create()} className="rounded-md bg-vermilion px-3 py-1.5 font-medium text-charcoal disabled:opacity-50">
          {busy ? "Starting…" : "Watch both"}
        </button>
      </div>
      {problem ? (
        <p role="alert" className="text-vermilion">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
