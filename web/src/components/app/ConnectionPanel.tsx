"use client";
import { useState } from "react";
import { buildConnectionExport } from "@/lib/agentic/export.js";

export type SiteRef = { id: string; networkName: string; networkUrl: string; origin: string };
export type Connection = { id: string; fromSiteId: string; toSiteId: string; createdAt: string };

function ExportBlock({ from, to }: { from: SiteRef; to: SiteRef }) {
  const ex = buildConnectionExport({ networkName: from.networkName, origin: from.origin }, { networkUrl: to.networkUrl, origin: to.origin, networkName: to.networkName, label: to.networkName });
  const parts: [string, string][] = [
    ["links.json", JSON.stringify(ex.linksJson, null, 2)],
    ["agent-manifest.json → allowed_peers", JSON.stringify({ allowed_peers: ex.allowedPeers }, null, 2)],
    ["Your agent's tools", JSON.stringify([ex.toolRef])],
    ["link_labels in the network", JSON.stringify(ex.linkLabel, null, 2)],
  ];
  return (
    <div className="space-y-3 text-xs">
      {parts.map(([title, body]) => (
        <div key={title} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-muted">{title}</span>
            <button type="button" onClick={() => navigator.clipboard?.writeText(body)} className="rounded border border-divider px-2 py-0.5 outline-none hover:border-vermilion focus-visible:ring-2 focus-visible:ring-vermilion">
              Copy
            </button>
          </div>
          <pre className="overflow-x-auto rounded-md border border-divider bg-charcoal p-2 font-mono">{body}</pre>
        </div>
      ))}
      <p className="text-muted">{ex.writesNote}</p>
    </div>
  );
}

// Choose another imported site, see the settings to paste, then save the connection after confirming.
export default function ConnectionPanel({ site, sites, connections, onChanged }: { site: SiteRef; sites: SiteRef[]; connections: Connection[]; onChanged: () => void }) {
  const others = sites.filter((s) => s.id !== site.id);
  // The site list can arrive after the first render, so fall back to the first other site.
  const [chosen, setChosen] = useState("");
  const toId = others.some((s) => s.id === chosen) ? chosen : (others[0]?.id ?? "");
  const [prepared, setPrepared] = useState<SiteRef | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const byId = new Map(sites.map((s) => [s.id, s]));
  const outgoing = connections.filter((c) => c.fromSiteId === site.id);

  async function save() {
    setConfirming(false);
    setError("");
    const r = await fetch("/api/connections", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fromSiteId: site.id, toSiteId: prepared!.id }) });
    if (!r.ok) setError("The connection couldn't be saved right now.");
    else {
      setPrepared(null);
      onChanged();
    }
  }

  async function remove(id: string) {
    await fetch("/api/connections/" + id, { method: "DELETE" });
    onChanged();
  }

  return (
    <section className="space-y-4 rounded-lg border border-divider bg-surface p-4 text-sm">
      <h2 className="font-semibold">Connections</h2>
      {others.length === 0 ? (
        <p className="text-muted">Import another site to connect this one to it.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1">
            <span className="block text-xs text-muted">Connect to</span>
            <select aria-label="Connect to" value={toId} onChange={(e) => setChosen(e.target.value)} className="rounded-md border border-divider bg-charcoal px-2 py-1.5 font-mono outline-none focus-visible:ring-2 focus-visible:ring-vermilion">
              {others.map((s) => (
                <option key={s.id} value={s.id} label={s.networkName}>
                  {s.networkName}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => setPrepared(byId.get(toId) ?? null)} className="rounded-md border border-divider px-3 py-1.5 outline-none hover:border-vermilion focus-visible:ring-2 focus-visible:ring-vermilion">
            Prepare connection
          </button>
        </div>
      )}
      {prepared ? (
        <div data-testid="connection-export" className="space-y-3">
          <p>
            So <span className="font-mono">{site.networkName}</span> may call <span className="font-mono">{prepared.networkName}</span>, paste these into {site.networkName}&apos;s site:
          </p>
          <ExportBlock from={site} to={prepared} />
          <button type="button" onClick={() => setConfirming(true)} className="rounded-md bg-vermilion px-3 py-1.5 font-medium text-charcoal outline-none focus-visible:ring-2 focus-visible:ring-ivory">
            Save connection
          </button>
        </div>
      ) : null}
      {confirming && prepared ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="save-conn" className="w-full max-w-md space-y-4 rounded-xl border border-divider bg-surface p-5">
            <h3 id="save-conn" className="font-semibold">
              Save this connection?
            </h3>
            <p className="text-muted">
              W3GENT records that {site.networkName} may call {prepared.networkName}. It changes nothing on either site.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => setConfirming(false)} className="rounded-md border border-divider px-3 py-2">
                Cancel
              </button>
              <button type="button" onClick={() => void save()} className="rounded-md bg-vermilion px-3 py-2 font-medium text-charcoal">
                Save
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {error ? <p role="alert" className="text-vermilion">{error}</p> : null}
      <div data-testid="saved-connections" className="space-y-3">
        {outgoing.map((c) => {
          const to = byId.get(c.toSiteId);
          if (!to) return null;
          return (
            <details key={c.id} className="rounded-md border border-divider p-3">
              <summary className="cursor-pointer">
                {site.networkName} → <span className="font-mono">{to.networkName}</span>
              </summary>
              <div className="mt-3 space-y-3">
                <ExportBlock from={site} to={to} />
                <button type="button" onClick={() => void remove(c.id)} className="rounded-md border border-divider px-3 py-1.5 text-xs hover:border-vermilion">
                  Remove connection
                </button>
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}
