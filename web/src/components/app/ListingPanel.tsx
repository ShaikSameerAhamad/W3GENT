"use client";
import { useState } from "react";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { CATEGORIES } from "@/lib/app/discover.js";

export type Listing = { status: "listed" | "hidden"; checkedAt: string; verifiedAt: string; failures: number; category?: string | null; checks: { id: string; status: "passed" | "failed"; detail: string }[] } | null;

const CHECK_TITLES: Record<string, string> = {
  https: "Served over HTTPS",
  manifest_found: "agent-manifest.json is public",
  manifest_cors: "Other sites may read the manifest (CORS)",
  manifest_valid: "The manifest lists this network",
  network_found: "The network file is public",
  network_cors: "Other sites may read the network file (CORS)",
  network_valid: "The network file is valid JSON",
  front_agent: "Its front agent is defined",
  two_agents: "It has at least two agents",
  owner_verified: "Its owner's verification code is still published",
};

// A site's place in W3GENT's open index: list it (owner verified + server files check), see the
// server's check results, or unlist it. W3GENT's server does the checks; nothing is taken on trust.
export default function ListingPanel({ siteId, listing, verified, canList, onChanged }: { siteId: string; listing: Listing; verified: boolean; canList?: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState<NonNullable<Listing>["checks"] | null>(null);

  async function act(method: "POST" | "DELETE") {
    setBusy(true);
    setError(null);
    setChecks(null);
    const r = await fetch(`/api/sites/${siteId}/list`, { method, headers: { "content-type": "application/json" }, body: method === "POST" ? "{}" : undefined }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (!r?.ok) {
      setError(reasonSentence(data?.reason || "backend_unavailable"));
      if (Array.isArray(data?.checks)) setChecks(data.checks);
    }
    setBusy(false);
    onChanged();
  }

  const [category, setCategory] = useState<string>(listing?.category ?? "");
  const [saved, setSaved] = useState<string | null>(null);
  // The owner's own category for Discover's chips; W3GENT never guesses one.
  async function choose(next: string) {
    setCategory(next);
    setSaved(null);
    setError(null);
    const r = await fetch(`/api/sites/${siteId}/list/category`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ category: next || null }) }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (!r?.ok) return setError(reasonSentence(data?.reason || "backend_unavailable"));
    setSaved(next ? `Saved: ${next}.` : "Saved: no category.");
  }
  const shown = checks || listing?.checks || null;
  return (
    <section data-testid="listing-panel" className="space-y-3 rounded-lg border border-divider bg-surface p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Public listing</h2>
        <span data-testid="listing-status" className={listing?.status === "listed" ? "font-medium text-vermilion" : "text-muted"}>
          {listing?.status === "listed" ? "Listed" : listing?.status === "hidden" ? "Hidden: its last recheck failed" : "Not listed"}
        </span>
      </div>
      <p className="text-muted">
        Listed sites appear in W3GENT&apos;s open index and its public index.json. Listing needs a verified owner and W3GENT&apos;s server checking the site&apos;s files; listings are rechecked daily.
      </p>
      <div className="flex flex-wrap gap-2">
        {listing ? (
          <button type="button" disabled={busy} onClick={() => void act("DELETE")} className="rounded-md border border-divider px-3 py-1.5 hover:border-vermilion disabled:opacity-50">
            Unlist
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy || !verified || canList === false}
          onClick={() => void act("POST")}
          className="rounded-md bg-vermilion px-3 py-1.5 font-medium text-charcoal disabled:opacity-50"
        >
          {listing ? "Check and list again" : "List publicly"}
        </button>
      </div>
      {!verified ? <p className="text-muted">Prove you run this site first.</p> : null}
      {error ? (
        <p role="alert" className="text-vermilion">
          {error}
        </p>
      ) : null}
      {listing?.status === "listed" ? (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`category-${siteId}`} className="text-dim">
            Category in Discover
          </label>
          <select id={`category-${siteId}`} value={category} onChange={(e) => void choose(e.target.value)} className="u-in !h-8 !w-auto">
            <option value="">No category</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {saved ? (
            <span role="status" className="text-xs text-faint">
              {saved}
            </span>
          ) : null}
        </div>
      ) : null}
      {listing ? <p className="text-xs text-muted">Last checked by W3GENT&apos;s server: {new Date(listing.checkedAt).toLocaleString()}</p> : null}
      {shown ? (
        <ul data-testid="files-check" className="space-y-0.5 text-xs">
          {shown.map((c) => (
            <li key={c.id}>
              <span className={c.status === "passed" ? "text-vermilion" : "font-medium"}>{c.status}</span> · {CHECK_TITLES[c.id] || c.id}
              {c.status === "failed" && c.detail !== "not checked" ? <span className="text-muted"> — {c.detail}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
