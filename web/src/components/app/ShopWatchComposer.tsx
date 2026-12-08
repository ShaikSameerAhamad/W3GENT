"use client";
import { useState } from "react";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { apiJson } from "@/components/app/reuse";
import { CADENCE_WORDS, SHOP_LABEL, SHOP_RECEIPT, shopCondition, type Watch } from "@/components/app/watch";

type Draft = {
  provider: { name: string; origin: string };
  item: string;
  itemName: string;
  pageUrl: string;
  currency: string | null;
  field: "price" | "in_stock";
  op: string;
  value: number;
  cadence: number;
  current: { value: number };
  trueNow: boolean;
};
const post = (path: string, body: unknown) => apiJson(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const money = (value: number, currency: string | null) => {
  try {
    return currency ? new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value) : String(value);
  } catch {
    return `${value} ${currency ?? ""}`.trim();
  }
};
const now = (d: Draft) => (d.field === "in_stock" ? (d.current.value ? "in stock" : "out of stock") : money(d.current.value, d.currency));

// Open 3: watch a product on a WooCommerce shop that published no W3GENT file. Paste its page;
// W3GENT's server reads the shop's public product data and shows what it found before anything starts.
export default function ShopWatchComposer({ onActivated, full }: { onActivated: (w: Watch) => void; full: boolean }) {
  const [form, setForm] = useState({ url: "", watchFor: "price", op: "lte", value: "", cadence: "900" });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const price = form.watchFor === "price";
  const valueOk = !price || (form.value.trim() !== "" && Number.isFinite(Number(form.value)) && Number(form.value) >= 0);
  const body = () => ({ url: form.url.trim(), field: price ? "price" : "in_stock", op: price ? form.op : "equals", value: price ? Number(form.value) : 1, cadence: Number(form.cadence) });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm({ ...form, [k]: e.target.value });
    setDraft(null);
    setProblem(null);
  };
  const preview = async () => {
    setBusy(true);
    setProblem(null);
    const r = await post("/api/watches/shop/draft", body());
    setBusy(false);
    if (!r.ok) return setProblem(reasonSentence(String(r.data?.reason || "backend_unavailable")));
    setDraft(r.data!.draft as Draft);
  };
  const start = async () => {
    setBusy(true);
    const r = await post("/api/watches/shop", body());
    setBusy(false);
    if (!r.ok) return setProblem(reasonSentence(String(r.data?.reason || "backend_unavailable")));
    setDraft(null);
    setForm({ ...form, url: "", value: "" });
    onActivated(r.data!.watch as Watch);
  };

  return (
    <div data-testid="shop-watch-composer" className="space-y-3 rounded-md border border-divider p-3 text-sm">
      <h3 className="font-semibold">Watch a product on any shop</h3>
      <p className="text-xs text-muted">For shops on WooCommerce that haven&apos;t published a W3GENT file. Paste the product&apos;s page and W3GENT&apos;s server reads the shop&apos;s public product data. Nothing about you is sent to the shop.</p>
      {full ? <p className="text-xs">This workspace already watches 5 products on shops. Delete one to add another.</p> : null}
      <label className="block space-y-1">
        <span>Product page address</span>
        <input value={form.url} onChange={set("url")} placeholder="https://shop.example/product/blue-mug/" inputMode="url" className="w-full rounded-md border border-divider bg-charcoal px-2 py-1.5" />
      </label>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="block space-y-1">
          <span>Tell me when</span>
          <select value={form.watchFor} onChange={set("watchFor")} className="w-full rounded-md border border-divider bg-charcoal px-2 py-1.5">
            <option value="price">the price is…</option>
            <option value="stock">it&apos;s back in stock</option>
          </select>
        </label>
        {price ? (
          <label className="block space-y-1">
            <span>Price</span>
            <span className="flex gap-2">
              <select aria-label="Comparison" value={form.op} onChange={set("op")} className="rounded-md border border-divider bg-charcoal px-2 py-1.5">
                <option value="lte">at or below</option>
                <option value="lt">below</option>
                <option value="gte">at or above</option>
                <option value="gt">above</option>
              </select>
              <input aria-label="Price to watch for" inputMode="decimal" value={form.value} onChange={set("value")} aria-invalid={!valueOk} className="w-full rounded-md border border-divider bg-charcoal px-2 py-1.5" />
            </span>
            {!valueOk && form.value !== "" ? <span className="block text-xs text-vermilion">Enter a price, like 24.99.</span> : null}
          </label>
        ) : null}
        <label className="block space-y-1">
          <span>How often W3GENT checks</span>
          <select value={form.cadence} onChange={set("cadence")} className="w-full rounded-md border border-divider bg-charcoal px-2 py-1.5">
            {[900, 3600].map((c) => (
              <option key={c} value={c}>
                {CADENCE_WORDS[c]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button type="button" disabled={busy || full || !form.url.trim() || !valueOk || (price && form.value === "")} onClick={() => void preview()} className="rounded-md border border-divider px-3 py-1.5 hover:border-vermilion disabled:opacity-50">
        {busy && !draft ? "Reading the shop…" : "Preview"}
      </button>
      {problem ? (
        <p role="alert" className="text-vermilion">
          {problem}
        </p>
      ) : null}
      {draft ? (
        <div data-testid="shop-watch-draft" className="space-y-2 rounded-md bg-charcoal p-3">
          <p className="text-xs font-semibold tracking-wide text-warn uppercase" data-testid="shop-label">
            {SHOP_LABEL}
          </p>
          <p>
            <a href={draft.pageUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
              {draft.itemName}
            </a>{" "}
            on {draft.provider.name}
          </p>
          <p data-testid="shop-watch-now">Now: {now(draft)}</p>
          <p data-testid="watch-true-now">
            {draft.trueNow ? `That's already true now. You'll be alerted the next time it becomes true after changing.` : `W3GENT will alert you once when it's ${shopCondition(draft)}, checking ${CADENCE_WORDS[draft.cadence]}, even when W3GENT is closed.`}
          </p>
          <p className="text-xs text-muted">
            The shop hasn&apos;t published this for watching, so W3GENT reads what its product page shows the public. {SHOP_RECEIPT}
          </p>
          <button type="button" disabled={busy} onClick={() => void start()} className="rounded-md bg-vermilion px-3 py-1.5 font-medium text-charcoal disabled:opacity-50">
            Start watching
          </button>
        </div>
      ) : null}
    </div>
  );
}
