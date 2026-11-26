"use client";
import { useEffect, useState } from "react";
import { previewFeed, type WatchDecl } from "@/lib/agentic/watch-preview.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { apiJson, type Capability } from "@/components/app/reuse";
import { CADENCE_WORDS, OP_SYMBOLS, type Watch } from "@/components/app/watch";

type Ask = (origin: string, purpose: string) => Promise<boolean>;
type Draft = {
  provider: { name: string; origin: string };
  item: string;
  field: string;
  op: string;
  value: number;
  cadence: number;
  current: { value: number; revision: string | null; sourceTime: string | null };
  trueNow: boolean;
  followupAction: string | null;
  describe: { title: string; condition: string };
};
const CADENCES = [60, 300, 900, 3600];
const post = (path: string, body: unknown) => apiJson(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

// Watch one item of a provider's declared feed: pick it from a live preview, draft (W3GENT's
// server reads the feed and says what is true now), then activate after confirming.
export default function WatchComposer({ cap, ask, onActivated }: { cap: Capability; ask: Ask; onActivated: (w: Watch) => void }) {
  const decl = cap.watch as unknown as WatchDecl;
  const numeric = (decl?.safe_fields || []).filter((f) => f.type === "integer" || f.type === "number");
  const cadences = CADENCES.filter((c) => c >= Number(decl?.min_poll_interval_seconds || 60));
  const [items, setItems] = useState<{ key: string; values: Record<string, number | string | boolean> }[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [form, setForm] = useState({ itemValue: "", field: numeric[0]?.name ?? "", op: "gt", value: "0", cadence: String(cadences[0] ?? 60) });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!decl) return;
    void previewFeed(decl, { ask }).then((r) => {
      if (!r.ok) return setProblem(r.reason === "consent_denied" ? "Nothing was sent to the provider, so its items can't be shown." : r.reason === "invalid_feed" ? "The provider's feed isn't valid JSON in the declared shape." : "The provider's feed couldn't be read right now.");
      setItems(r.items);
      setForm((f) => ({ ...f, itemValue: f.itemValue || r.items[0]?.key || "" }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cap.id]);

  if (!decl) return <p className="text-sm">This site doesn&apos;t declare any feed that can be watched.</p>;
  // An empty box is not 0 (Plan 6 minor): only a written, finite number can be watched.
  const valueOk = form.value.trim() !== "" && Number.isFinite(Number(form.value));
  const body = () => ({ capabilityId: cap.id, itemValue: form.itemValue, field: form.field, op: form.op, value: Number(form.value), cadence: Number(form.cadence) });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm({ ...form, [k]: e.target.value });
    setDraft(null);
  };

  const preview = async () => {
    setBusy(true);
    setProblem(null);
    const r = await post("/api/watches/draft", body());
    setBusy(false);
    if (!r.ok) return setProblem(reasonSentence(String(r.data?.reason || "backend_unavailable")));
    setDraft(r.data!.draft as Draft);
  };
  const activate = async () => {
    setBusy(true);
    const r = await post("/api/watches", body());
    setBusy(false);
    setConfirming(false);
    if (!r.ok) return setProblem(reasonSentence(String(r.data?.reason || "backend_unavailable")));
    onActivated(r.data!.watch as Watch);
  };
  const item = items?.find((i) => i.key === form.itemValue);

  return (
    <div data-testid="watch-composer" className="space-y-3 rounded-md border border-divider p-3 text-sm">
      <h3 className="font-semibold">
        Watch {cap.providerName}&apos;s <span className="font-mono">{cap.actionName}</span>
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block space-y-1">
          <span>Item ({decl.item_key})</span>
          {items?.length ? (
            <select value={form.itemValue} onChange={set("itemValue")} className="w-full rounded-md border border-divider bg-charcoal px-2 py-1.5">
              {items.map((i) => (
                <option key={i.key} value={i.key}>
                  {i.key}
                </option>
              ))}
            </select>
          ) : (
            <input value={form.itemValue} onChange={set("itemValue")} className="w-full rounded-md border border-divider bg-charcoal px-2 py-1.5" />
          )}
          {item ? (
            <span className="block text-xs text-muted">
              Now:{" "}
              {Object.entries(item.values)
                .map(([k, v]) => `${k} ${v}`)
                .join(", ")}
            </span>
          ) : null}
        </label>
        <label className="block space-y-1">
          <span>Number to watch</span>
          <select value={form.field} onChange={set("field")} className="w-full rounded-md border border-divider bg-charcoal px-2 py-1.5">
            {numeric.map((f) => (
              <option key={f.name} value={f.name}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span>Condition</span>
          <span className="flex gap-2">
            <select aria-label="Comparison" value={form.op} onChange={set("op")} className="rounded-md border border-divider bg-charcoal px-2 py-1.5">
              {Object.entries(OP_SYMBOLS).map(([op, s]) => (
                <option key={op} value={op}>
                  {s}
                </option>
              ))}
            </select>
            <input aria-label="Value" inputMode="decimal" value={form.value} onChange={set("value")} aria-invalid={!valueOk} className="w-full rounded-md border border-divider bg-charcoal px-2 py-1.5" />
          </span>
          {!valueOk ? <span className="block text-xs text-vermilion">Enter a number.</span> : null}
        </label>
        <label className="block space-y-1">
          <span>How often W3GENT checks</span>
          <select value={form.cadence} onChange={set("cadence")} className="w-full rounded-md border border-divider bg-charcoal px-2 py-1.5">
            {cadences.map((c) => (
              <option key={c} value={c}>
                {CADENCE_WORDS[c]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button type="button" disabled={busy || !form.itemValue || !form.field || !valueOk} onClick={() => void preview()} className="rounded-md border border-divider px-3 py-1.5 hover:border-vermilion disabled:opacity-50">
        Preview
      </button>
      {problem ? (
        <p role="alert" className="text-vermilion">
          {problem}
        </p>
      ) : null}
      {draft ? (
        <div data-testid="watch-draft" className="space-y-2 rounded-md bg-charcoal p-3">
          <p>
            W3GENT will check <span className="font-mono">{draft.describe.condition}</span> on {draft.item} at {draft.provider.name} ({draft.provider.origin}), {CADENCE_WORDS[draft.cadence]}, even when W3GENT is closed.
          </p>
          <p data-testid="watch-true-now">
            {draft.trueNow
              ? `This is already true now (${draft.field} is ${draft.current.value}). You'll be alerted the next time it becomes true after being false.`
              : `Not true now (${draft.field} is ${draft.current.value}).`}
          </p>
          <p className="text-xs text-muted">
            {draft.followupAction ? `On a match, W3GENT offers ${draft.followupAction} in ${draft.provider.name}'s own window, after rechecking. ` : ""}A match is never a reservation.
          </p>
          <button type="button" disabled={busy} onClick={() => setConfirming(true)} className="rounded-md bg-vermilion px-3 py-1.5 font-medium text-charcoal disabled:opacity-50">
            Activate watch
          </button>
        </div>
      ) : null}
      {confirming && draft ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="watch-confirm" className="w-full max-w-md space-y-3 rounded-xl border border-divider bg-surface p-5">
            <h2 id="watch-confirm" className="text-base font-semibold">
              Activate this watch?
            </h2>
            <p>
              W3GENT&apos;s server will read {draft.provider.name}&apos;s public feed {CADENCE_WORDS[draft.cadence]} and alert you when {draft.describe.condition} becomes true for {draft.item}. You can pause or delete it at any time.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirming(false)} className="rounded-md border border-divider px-3 py-2">
                Cancel
              </button>
              <button type="button" disabled={busy} onClick={() => void activate()} className="rounded-md bg-vermilion px-3 py-2 font-medium text-charcoal disabled:opacity-50">
                Activate
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
