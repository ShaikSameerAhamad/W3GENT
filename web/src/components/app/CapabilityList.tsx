"use client";
import { useState } from "react";
import { captureCapabilities, declarationStatus } from "@/lib/agentic/capture.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { ShareComposer } from "@/components/app/ShareComposer";
import { apiJson, basisSentence, effectLabel, loadBridgeClient, reuseLabel, type Capability } from "@/components/app/reuse";

export type SiteRef = { id: string; networkUrl: string; origin: string; networkName: string };
export type Ask = (origin: string, purpose: string) => Promise<boolean>;

const DECLARATION_WORDS: Record<string, string> = {
  declared: "declared in the site's own /.well-known/w3gent.json",
  none: "none published (shared reads may be reused; writes may not)",
  invalid: "published but not valid, so reuse is off",
  unavailable: "couldn't be read just now, so reuse is off",
  other_network: "published for another network on this site",
};

// Ask the site's bridge (in this browser, after consent) which actions it shares, and keep them.
export async function readSiteCapabilities(site: SiteRef, ask: Ask): Promise<{ error: string | null; mismatch: boolean }> {
  const got = await captureCapabilities(site, { ask, Client: await loadBridgeClient() });
  if (!got.ok) return { error: reasonSentence(got.reason), mismatch: false };
  const r = await apiJson(`/api/sites/${site.id}/capabilities`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ bridgeUrl: got.bridgeUrl, providerName: got.providerName, catalog: got.catalog }),
  });
  return { error: r.ok ? null : reasonSentence(String(r.data?.reason || "backend_unavailable")), mismatch: got.declarationMismatch };
}

// One site's capabilities: read them from its bridge (after consent), see what the provider
// allows, and make shares. "verified owner" or "not verified" sits next to every capability.
export default function CapabilityList({ site, caps, ask, onChanged }: { site: SiteRef; caps: Capability[]; ask: Ask; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [composing, setComposing] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);

  const read = async () => {
    setBusy(true);
    setError(null);
    const got = await readSiteCapabilities(site, ask);
    setBusy(false);
    if (got.error) setError(got.error);
    setMismatch(got.mismatch);
    onChanged();
  };

  const declaration = declarationStatus(caps);
  return (
    <section data-testid={`capabilities-${site.networkName}`} className="space-y-3 rounded-lg border border-divider bg-surface p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          <span className="font-mono">{site.networkName}</span> <span className="text-xs font-normal text-muted">{site.origin}</span>
        </h3>
        <button type="button" disabled={busy} onClick={() => void read()} className="rounded-md border border-divider px-3 py-1.5 hover:border-vermilion disabled:opacity-50">
          {busy ? "Reading…" : caps.length ? "Read capabilities again" : "Read capabilities"}
        </button>
      </div>
      {declaration ? (
        <p className="text-xs text-muted">
          Reuse declaration: {DECLARATION_WORDS[declaration]} · checked by W3GENT&apos;s server {new Date(caps[0].readAt).toLocaleString()}
        </p>
      ) : (
        <p className="text-xs text-muted">Not read yet. Reading asks this site&apos;s bridge, in your browser, which actions it shares.</p>
      )}
      {mismatch ? <p className="text-xs">The manifest&apos;s w3gent block differs from /.well-known/w3gent.json; W3GENT follows the file.</p> : null}
      {error ? (
        <p role="alert" className="text-vermilion">
          {error}
        </p>
      ) : null}
      {caps.length ? (
        <ul className="space-y-3">
          {caps.map((c) => (
            <li key={c.id} data-testid={`capability-${c.actionName}`} className="space-y-1 border-t border-divider pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono">{c.actionName}</span>
                <span className="text-xs text-muted">{effectLabel(c.effect)}</span>
                <span className={c.reuse === "none" ? "text-xs text-muted" : "text-xs font-medium text-good"}>{reuseLabel(c)}</span>
                {c.siteVerified ? <span className="rounded border border-divider px-1.5 text-xs">you proved you run this site</span> : null}
              </div>
              {c.description ? <p className="text-xs">{c.description}</p> : null}
              <p className="text-xs text-muted">{basisSentence(c)}</p>
              {c.watch && c.basis === "declared" && c.effect === "read" ? (
                <p className="text-xs text-muted">
                  Its provider declares a public feed you can watch.{" "}
                  <a href={`/app/waits/new?capability=${c.id}`} className="font-medium text-vermilion underline">
                    Watch this
                  </a>
                </p>
              ) : null}
              {c.reuse !== "none" ? (
                composing === c.id ? (
                  <ShareComposer
                    cap={c}
                    onPublished={() => {
                      setMade(c.id);
                      setComposing(null);
                      onChanged();
                    }}
                  />
                ) : (
                  <button type="button" onClick={() => setComposing(c.id)} className="rounded-md border border-divider px-3 py-1 text-xs hover:border-vermilion">
                    Create a share
                  </button>
                )
              ) : null}
              {made === c.id ? (
                <p role="status" className="text-xs">
                  Share published. Its link and embed code are under <a href="#shares" className="underline">Your shares</a>.
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
