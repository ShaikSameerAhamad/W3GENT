"use client";
import { PageHead } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { useState } from "react";
import { useConsent } from "@/components/app/useConsent";
import { useChangeReview } from "@/components/app/ChangeReview";
import OpenIndex from "@/components/app/OpenIndex";
import PackageCheck from "@/components/app/PackageCheck";
import { importSite, reasonSentence, type ImportResult } from "@/components/app/importSite";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";

type NandaResult = { orgId: string; name: string; domain: string | null; identifier: string; domainVerified: boolean };

function Outcome({ result, onChoose }: { result: ImportResult & { input?: string; source?: string }; onChoose: (network: string) => void }) {
  if (result.ok) {
    return (
      <p role="status" className="text-sm">
        Imported {result.site.networkName}.{" "}
        {result.cosmetic ? "Its files changed, but nothing W3GENT reads did. " : null}
        <Link className="text-ember-ink underline underline-offset-4" href={`/app/s/${result.site.id}`}>
          Open {result.site.networkName}
        </Link>
      </p>
    );
  }
  const name = result.input ? result.input.replace(/\/+$/, "").split("/").pop() : undefined;
  return (
    <div role="alert" className="space-y-2 text-sm">
      <p>
        {reasonSentence(result.reason, result.detail, name)} <span className="u-mono text-xs text-faint">({result.reason})</span>
      </p>
      {result.networks?.length ? (
        <div className="space-y-1">
          <p className="text-dim">{result.reason === "network_choice" ? "Choose a network:" : "It publishes:"}</p>
          <ul className="flex flex-wrap gap-2">
            {result.networks.map((n) => (
              <li key={n}>
                <button type="button" onClick={() => onChoose(n)} className="u-b u-mono" data-size="sm">
                  {n}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export default function Discover() {
  // Imports are saved to this browser's workspace, so it must exist (cookie set, row created) first.
  const ws = useWorkspace();
  const { ask, dialog } = useConsent();
  const { review, dialog: changeDialog } = useChangeReview();
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [pkg, setPkg] = useState<{ url: string; n: number } | null>(null);
  const [result, setResult] = useState<(ImportResult & { input?: string; source?: "url" | "directory" | "nanda" }) | null>(null);
  const [query, setQuery] = useState("");
  const [nanda, setNanda] = useState<NandaResult[] | null | "error" | "loading">(null);

  async function run(input: string, source: "url" | "directory" | "nanda", networkName?: string) {
    setBusy(true);
    setResult(null);
    try {
      const r = await importSite(input, { ask, source, networkName, review });
      setResult({ ...r, source, input: networkName ? input.replace(/\/+$/, "") + "/" + networkName : input });
    } catch (e) {
      setResult({ ok: false, reason: "unknown", detail: String((e as Error)?.message || e).slice(0, 200), input });
    } finally {
      setBusy(false);
    }
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setNanda("loading");
    try {
      const r = await fetch("/api/nanda/search?q=" + encodeURIComponent(query.trim()), { cache: "no-store" });
      const d = await r.json().catch(() => null);
      setNanda(r.ok && Array.isArray(d?.results) ? d.results : "error");
    } catch {
      setNanda("error");
    }
  }

  // A pasted address (has a dot or a scheme, no spaces) is offered for import; anything else searches.
  const looksLikeAddress = (t: string) => /^\s*(https?:\/\/)?[^\s/]+\.[^\s]+\s*$/i.test(t) || /^\s*https?:\/\//i.test(t);
  // A WebAgentica package link goes to the package check, not to Import.
  const isPackage = (t: string) => /^\s*https?:\/\/\S+\.(pkg|zip)(\?\S*)?\s*$/i.test(t);
  const isSite = (t: string) => looksLikeAddress(t) && !isPackage(t);
  const base = (input: string) => {
    try {
      return new URL(input).origin;
    } catch {
      return input;
    }
  };

  return (
    <div>
      {dialog}
      {changeDialog}
      <PageHead title="Discover" meta="Agentic sites in W3GENT's open index, the official directory and NANDA Index. Add one to your workspace in a click.">
        {/* Compare lives here, not in the main menu: it helps only when sites offer the same service. */}
        <Link href="/app/compare" className="u-b">
          Compare similar sites
        </Link>
      </PageHead>
      {ws.status !== "ready" ? (
        <p role="status" className="u-pn u-pad mb-4 text-sm text-dim">
          {STATUS_MESSAGES[ws.status]}
        </p>
      ) : null}

      <form
        className="mb-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (isPackage(address)) setPkg((p) => ({ url: address.trim(), n: (p?.n ?? 0) + 1 }));
          else if (isSite(address)) void run(address.trim(), "url");
        }}
      >
        <label htmlFor="site-address" className="u-label">
          Search sites, or paste a site address
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id="site-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="repairs, parts… or https://site.example"
            className="u-in min-w-0 flex-1 basis-64 !h-10"
          />
          {isPackage(address) ? (
            <Button type="submit" variant="primary" className="!h-10">
              Check this package
            </Button>
          ) : isSite(address) ? (
            <Button type="submit" variant="primary" className="!h-10" disabled={busy || ws.status !== "ready"}>
              Import
            </Button>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-faint">{isPackage(address) ? "W3GENT's server reads the package after you allow it. Nothing is installed or run." : looksLikeAddress(address) ? "W3GENT asks before it contacts the site, then reads its public agent files in this browser." : "Typing filters the index below. Paste an address to add a site that isn't listed."}</p>
        {result ? (
          <div className="mt-3">
            <Outcome result={result} onChoose={(n) => void run(result.ok ? address : result.base ? result.base + "/" : base(result.input || address), result.source || "url", n)} />
          </div>
        ) : null}
      </form>

      <OpenIndex
        query={looksLikeAddress(address) ? "" : address}
        disabled={busy || ws.status !== "ready"}
        onImport={(e) => void run(e.networkUrls[0] || e.url + "/", e.sources.includes("directory") ? "directory" : "url")}
      />

      <div className="mt-10 grid gap-7 desk:grid-cols-2">
        <PackageCheck request={pkg} />

      <section className="u-pn u-pad space-y-3">
        <h2 className="u-h2">Search NANDA Index</h2>
        <form className="flex flex-wrap gap-2" onSubmit={search}>
          <input
            aria-label="Search NANDA Index"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="travel, repairs, calendar…"
            className="u-in min-w-0 flex-1"
          />
          <button type="submit" disabled={query.trim().length < 2} className="u-b">
            Search
          </button>
        </form>
        <p className="text-xs text-faint">NANDA lists organisations and agents of many kinds; W3GENT can import only those that publish an Open Agentic Web agent-manifest.json.</p>
        {nanda === "loading" ? (
          <p role="status" className="text-sm text-dim">Searching…</p>
        ) : nanda === "error" ? (
          <p role="alert" className="text-sm text-warn">NANDA Index search is unavailable right now.</p>
        ) : nanda && nanda.length === 0 ? (
          <p className="text-sm text-faint">No NANDA Index entries match.</p>
        ) : nanda ? (
          <ul className="u-pn u-rows text-sm">
            {nanda.map((n) => (
              <li key={n.orgId + n.identifier} className="u-r flex-wrap">
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">
                    {n.name} {n.domainVerified ? <span className="u-tag ml-1">verified domain</span> : null}
                  </p>
                  <p className="u-mono break-all text-xs text-faint">{n.domain ?? n.identifier}</p>
                </div>
                {n.domain ? (
                  <button type="button" disabled={busy || ws.status !== "ready"} onClick={() => void run("https://" + n.domain, "nanda")} className="u-b" data-size="sm">
                    Check for an agentic site
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      </div>
    </div>
  );
}
