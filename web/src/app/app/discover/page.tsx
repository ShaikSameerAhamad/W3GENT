"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useConsent } from "@/components/app/useConsent";
import { useChangeReview } from "@/components/app/ChangeReview";
import { importSite, reasonSentence, type ImportResult } from "@/components/app/importSite";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";

type Entry = { name: string; url: string; description: string; team: string; agentUrl: string | null };
type NandaResult = { orgId: string; name: string; domain: string | null; identifier: string; domainVerified: boolean };

function Outcome({ result, onChoose }: { result: ImportResult & { input?: string; source?: string }; onChoose: (network: string) => void }) {
  if (result.ok) {
    return (
      <p role="status" className="text-sm">
        Imported {result.site.networkName}.{" "}
        {result.cosmetic ? "Its files changed, but nothing W3GENT reads did. " : null}
        <Link className="text-vermilion underline underline-offset-4" href={`/app/sites/${result.site.id}`}>
          Open {result.site.networkName}
        </Link>
      </p>
    );
  }
  const name = result.input ? result.input.replace(/\/+$/, "").split("/").pop() : undefined;
  return (
    <div role="alert" className="space-y-2 text-sm">
      <p>
        {reasonSentence(result.reason, result.detail, name)} <span className="font-mono text-xs text-muted">({result.reason})</span>
      </p>
      {result.networks?.length ? (
        <div className="space-y-1">
          <p className="text-muted">{result.reason === "network_choice" ? "Choose a network:" : "It publishes:"}</p>
          <ul className="flex flex-wrap gap-2">
            {result.networks.map((n) => (
              <li key={n}>
                <button type="button" onClick={() => onChoose(n)} className="rounded-md border border-divider px-2 py-1 font-mono outline-none hover:border-vermilion focus-visible:ring-2 focus-visible:ring-vermilion">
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
  const [result, setResult] = useState<(ImportResult & { input?: string; source?: "url" | "directory" | "nanda" }) | null>(null);
  const [directory, setDirectory] = useState<Entry[] | null | "error">(null);
  const [query, setQuery] = useState("");
  const [nanda, setNanda] = useState<NandaResult[] | null | "error" | "loading">(null);

  useEffect(() => {
    fetch("/api/directory", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setDirectory(Array.isArray(d?.entries) ? d.entries : "error"))
      .catch(() => setDirectory("error"));
  }, []);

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

  const base = (input: string) => {
    try {
      return new URL(input).origin;
    } catch {
      return input;
    }
  };

  return (
    <div className="space-y-8">
      {dialog}
      {changeDialog}
      <h1 className="text-2xl font-semibold tracking-tight">Discover</h1>
      {ws.status !== "ready" ? (
        <p role="status" className="rounded-lg border border-divider bg-surface p-4 text-sm text-muted">{STATUS_MESSAGES[ws.status]}</p>
      ) : null}

      <section className="space-y-3 rounded-lg border border-divider bg-surface p-4">
        <h2 className="text-sm font-semibold">Add by address</h2>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (address.trim()) void run(address.trim(), "url");
          }}
        >
          <label htmlFor="site-address" className="sr-only">
            Site address
          </label>
          <input
            id="site-address"
            aria-label="Site address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="https://site.example or https://site.example/network_name"
            className="min-w-0 flex-1 rounded-md border border-divider bg-charcoal px-3 py-2 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-vermilion"
          />
          <button type="submit" disabled={busy || ws.status !== "ready"} className="rounded-md bg-vermilion px-4 py-2 text-sm font-medium text-charcoal outline-none focus-visible:ring-2 focus-visible:ring-ivory disabled:opacity-50">
            Import
          </button>
        </form>
        <p className="text-xs text-muted">W3GENT asks before it contacts the site, then reads its public agent files in this browser.</p>
        {result ? <Outcome result={result} onChoose={(n) => void run(result.ok ? address : result.base ? result.base + "/" : base(result.input || address), result.source || "url", n)} /> : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">From the official directory</h2>
        {directory === null ? (
          <p role="status" className="text-sm text-muted">Loading the official directory…</p>
        ) : directory === "error" ? (
          <p role="alert" className="text-sm text-muted">The official directory couldn&apos;t be loaded right now.</p>
        ) : (
          <ul className="divide-y divide-divider rounded-lg border border-divider bg-surface text-sm">
            {directory.map((d) => (
              <li key={d.url} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">{d.name}</p>
                  <p className="text-muted">{d.description}</p>
                  <p className="break-all font-mono text-xs text-muted">{d.url}</p>
                </div>
                <button type="button" disabled={busy || ws.status !== "ready"} onClick={() => void run(d.url, "directory")} className="rounded-md border border-divider px-3 py-1.5 outline-none hover:border-vermilion focus-visible:ring-2 focus-visible:ring-vermilion disabled:opacity-50">
                  Import {d.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Search NANDA Index</h2>
        <form className="flex flex-wrap gap-2" onSubmit={search}>
          <input
            aria-label="Search NANDA Index"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="travel, repairs, calendar…"
            className="min-w-0 flex-1 rounded-md border border-divider bg-charcoal px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-vermilion"
          />
          <button type="submit" disabled={query.trim().length < 2} className="rounded-md border border-divider px-4 py-2 text-sm outline-none hover:border-vermilion focus-visible:ring-2 focus-visible:ring-vermilion disabled:opacity-50">
            Search
          </button>
        </form>
        <p className="text-xs text-muted">NANDA lists organisations and agents of many kinds; W3GENT can import only those that publish an Open Agentic Web agent-manifest.json.</p>
        {nanda === "loading" ? (
          <p role="status" className="text-sm text-muted">Searching…</p>
        ) : nanda === "error" ? (
          <p role="alert" className="text-sm text-muted">NANDA Index search is unavailable right now.</p>
        ) : nanda && nanda.length === 0 ? (
          <p className="text-sm text-muted">No NANDA Index entries match.</p>
        ) : nanda ? (
          <ul className="divide-y divide-divider rounded-lg border border-divider bg-surface text-sm">
            {nanda.map((n) => (
              <li key={n.orgId + n.identifier} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">
                    {n.name} {n.domainVerified ? <span className="ml-1 rounded border border-divider px-1.5 py-0.5 text-xs text-muted">verified domain</span> : null}
                  </p>
                  <p className="break-all font-mono text-xs text-muted">{n.domain ?? n.identifier}</p>
                </div>
                {n.domain ? (
                  <button type="button" disabled={busy || ws.status !== "ready"} onClick={() => void run("https://" + n.domain, "nanda")} className="rounded-md border border-divider px-3 py-1.5 outline-none hover:border-vermilion focus-visible:ring-2 focus-visible:ring-vermilion disabled:opacity-50">
                    Check for an agentic site
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
