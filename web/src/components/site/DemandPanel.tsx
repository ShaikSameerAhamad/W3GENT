"use client";
import { useCallback, useEffect, useState } from "react";
import Skeleton from "@/components/app/Skeleton";
import { apiJson } from "@/components/app/reuse";
import { IconUsers } from "@/components/shell/icons";
import type { Demand, DemandItem } from "@/components/app/o2-types";

const OPS: Record<string, string> = { gt: ">", gte: "≥", equals: "=", lte: "≤", lt: "<" };
const few = (n: number | null) => (n === null ? "fewer than 3" : String(n));
const host = (h: string) => (h === "w3gent.vercel.app" ? "W3GENT" : h);

// One item's row, in D1's exact copy. Used by the Waiting page and the public dashboard.
export function DemandRow({ i }: { i: DemandItem }) {
  return (
    <li className="space-y-1.5 py-3.5">
      <p className="text-sm text-ink">
        <span className="font-mono">{i.item}</span> · {i.watching} watching · {few(i.joinedToday)} joined today
      </p>
      {i.conditions.length || i.otherConditions ? (
        <ul className="flex flex-wrap gap-1.5 text-xs text-dim">
          {i.conditions.map((c) => (
            <li key={c.field + c.op + c.value} className="rounded-full border border-line bg-well px-2.5 py-0.5 font-mono">
              {c.field} {OPS[c.op] ?? c.op} {c.value} · {c.watching}
            </li>
          ))}
          {i.otherConditions !== 0 ? <li className="rounded-full border border-line px-2.5 py-0.5">Other conditions · {few(i.otherConditions)}</li> : null}
        </ul>
      ) : null}
      {i.startedFrom.length ? <p className="text-xs text-faint">Started from: {i.startedFrom.map((s) => `${host(s.host)} ${s.watching}`).join(" · ")}</p> : null}
    </li>
  );
}

export function DemandList({ items, hiddenItems, limit }: { items: DemandItem[]; hiddenItems: number; limit?: number }) {
  if (!items.length)
    return (
      <p className="flex items-center gap-3 rounded-xl bg-well px-4 py-3.5 text-sm text-dim">
        <IconUsers size={18} className="text-faint" />
        {hiddenItems ? "No item has 3 or more watchers yet." : "No one watches this site's items on W3GENT yet."}
      </p>
    );
  return <ul className="divide-y divide-line">{(limit ? items.slice(0, limit) : items).map((i) => <DemandRow key={i.actionName + i.item} i={i} />)}</ul>;
}

// Who's waiting for a verified owner (D1 Task 2's copy), with the demand key for their own admin.
export default function DemandPanel({ siteId }: { siteId: string }) {
  const [demand, setDemand] = useState<Demand | "root" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState<{ key: string; endpoint: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const load = useCallback(async () => {
    const r = await apiJson(`/api/sites/${siteId}/demand`);
    if (r.status === 409) return setDemand("root");
    if (!r.ok) return setError("W3GENT couldn't load who's waiting. Try again in a moment.");
    setDemand(r.data as unknown as Demand);
  }, [siteId]);
  useEffect(() => {
    void load();
  }, [load]);
  const keyAction = async (method: "POST" | "DELETE") => {
    setBusy(true);
    setCopied(false);
    const r = await apiJson(`/api/sites/${siteId}/demand-key`, { method, headers: { "content-type": "application/json" }, body: "{}" });
    setBusy(false);
    if (!r.ok) return setError("That didn't work. Try again in a moment.");
    // The key lives only in this page's memory: it's gone on reload, as W3GENT shows it once.
    setKey(method === "POST" ? { key: String(r.data!.key), endpoint: String(r.data!.endpoint) } : null);
    await load();
  };

  if (error) return <p role="alert" className="ws-panel p-5 text-sm text-warn">{error}</p>;
  if (demand === null) return <div className="ws-panel p-5"><Skeleton lines={4} /></div>;
  if (demand === "root") return <p className="ws-panel p-5 text-sm text-dim">Demand is shown for sites at the root of their origin.</p>;
  const hasKey = Boolean(demand.keyCreatedAt);
  return (
    <div className="space-y-4">
      <section className="ws-panel p-5">
        <h2 className="text-[15px] font-semibold">Who&apos;s waiting</h2>
        <p className="mt-0.5 mb-2 max-w-2xl text-[13px] leading-relaxed text-dim">Workspaces on W3GENT watching your declared items. Counts only: a number under 3 shows as &quot;fewer than 3&quot;, and no one&apos;s identity or data is shared.</p>
        <DemandList items={demand.items} hiddenItems={demand.hiddenItems} />
      </section>
      <section className="ws-panel space-y-3 p-5">
        <h2 className="text-[15px] font-semibold">Show this in your own admin</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={hasKey ? "ws-ghost" : "ws-btn"} disabled={busy} onClick={() => void keyAction("POST")}>
            {hasKey ? "Replace key" : "Create a demand key"}
          </button>
          {hasKey ? (
            <button type="button" className="ws-ghost" disabled={busy} onClick={() => void keyAction("DELETE")}>
              Revoke key
            </button>
          ) : null}
        </div>
        {key ? (
          <div className="space-y-2 rounded-xl border border-ember/25 bg-ember/[0.06] p-4 text-sm">
            <p className="font-medium text-ink">Copy this key now; W3GENT shows it once.</p>
            <div className="flex flex-wrap gap-2">
              <input data-testid="demand-key" readOnly value={key.key} aria-label="Demand key" className="min-w-0 flex-1 basis-72 rounded-[10px] border border-line bg-well px-3 py-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className="ws-ghost" onClick={() => void navigator.clipboard?.writeText(key.key).then(() => setCopied(true))}>
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="text-xs text-dim">
              Your server sends it as <code className="font-mono">Authorization: Bearer &lt;key&gt;</code> to <code className="font-mono break-all">{key.endpoint}</code>.
            </p>
          </div>
        ) : hasKey ? (
          <p className="text-xs text-faint">A key was made on {new Date(demand.keyCreatedAt!).toLocaleDateString()}. W3GENT keeps only its hash.</p>
        ) : null}
      </section>
    </div>
  );
}
