"use client";
import { useCallback, useEffect, useState } from "react";
import { limitsLine } from "@/lib/agentic/limits-line.js";
import { useParams, useRouter } from "next/navigation";
import SiteGraph from "@/components/app/SiteGraph";
import TestTrace, { type Step } from "@/components/app/TestTrace";
import ConnectionPanel, { type Connection, type SiteRef } from "@/components/app/ConnectionPanel";
import { useConsent } from "@/components/app/useConsent";
import { reasonSentence } from "@/components/app/importSite";
import { runLiveTest, createBrowserEngine } from "@/lib/agentic/live-test.js";
import { preflightLiveTest } from "@/lib/agentic/preflight.js";
import { inspectSite, loadRuntimeModules } from "@/lib/agentic/inspect.js";
import { conformanceReport } from "@/lib/agentic/conformance.js";
import { modelFit, activeModel } from "@/lib/agentic/model-fit.js";
import TrustCard, { type Verification } from "@/components/app/TrustCard";
import ListingPanel, { type Listing } from "@/components/app/ListingPanel";
import ConformanceReport from "@/components/app/ConformanceReport";
import CapabilityList from "@/components/app/CapabilityList";
import SiteSharesPanel from "@/components/app/SiteSharesPanel";
import { declarationStatus } from "@/lib/agentic/capture.js";
import type { Capability } from "@/components/app/reuse";

import type { Snapshot } from "@/lib/agentic/snapshot.js";
type Site = SiteRef & { status: string; source: string; manifestHash: string; networkHash: string; fetchedAt: string; snapshot: Snapshot };
type TestRun = { id: string; outcome: "passed" | "failed"; reason: string | null; steps: Step[]; startedAt: string; endedAt: string; shared?: boolean };
type Detail = { site: Site; tests: TestRun[]; connections: Connection[]; verification: Verification | null; listing: Listing };
type ModelAsk = { tested: string[]; active: string; resolve: (ok: boolean) => void };

type Live = { running: boolean; steps: Step[]; saveError?: boolean; result?: { outcome: string; reason: string | null; reply: string | null; ran?: boolean } };

export default function SiteDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { ask, dialog } = useConsent();
  const [detail, setDetail] = useState<Detail | null | "missing" | "error">(null);
  const [sites, setSites] = useState<SiteRef[]>([]);
  const [live, setLive] = useState<Live>({ running: false, steps: [] });
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [modelAsk, setModelAsk] = useState<ModelAsk | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [share, setShare] = useState<{ testId: string; link: string | null; error?: string } | null>(null);
  const [caps, setCaps] = useState<Capability[]>([]);
  const loadCaps = useCallback(async () => {
    const r = await fetch("/api/capabilities", { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    setCaps(Array.isArray(d?.capabilities) ? d.capabilities.filter((c: Capability) => c.siteId === id) : []);
  }, [id]);
  useEffect(() => {
    void loadCaps();
  }, [loadCaps]);
  // This workspace's WebAgentica package checks, by origin (Plan 7b), for the trust card.
  const [packages, setPackages] = useState<{ origin: string; status: string; packageUrl: string }[]>([]);
  useEffect(() => {
    void fetch("/api/packages", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPackages(Array.isArray(d?.checks) ? d.checks : []))
      .catch(() => null);
  }, []);
  const [nandaFlags, setNandaFlags] = useState<Map<string, { listed: boolean; domainVerified: boolean }>>(new Map());

  // The open index says which sites are also in NANDA Index (checked by W3GENT's server).
  useEffect(() => {
    fetch("/api/index", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!Array.isArray(d?.entries)) return;
        const flags = new Map<string, { listed: boolean; domainVerified: boolean }>();
        for (const e of d.entries) {
          try {
            if (e?.nanda?.listed) flags.set(new URL(e.url).origin, e.nanda);
          } catch {}
        }
        setNandaFlags(flags);
      })
      .catch(() => null);
  }, []);

  const load = useCallback(async () => {
    try {
      const [d, list] = await Promise.all([fetch(`/api/sites/${id}`, { cache: "no-store" }), fetch("/api/sites", { cache: "no-store" })]);
      if (d.status === 404) return setDetail("missing");
      if (!d.ok) return setDetail("error");
      setDetail(await d.json());
      if (list.ok) setSites(((await list.json()).sites as SiteRef[]) || []);
    } catch {
      setDetail("error");
    }
  }, [id]);

  useEffect(() => {
    void (async () => {
      // Make sure the workspace cookie exists before reading records.
      await fetch("/api/workspace/ensure", { method: "POST" }).catch(() => null);
      await load();
    })();
  }, [load]);

  async function runTest(site: Site) {
    // A site that says which models it was tested with gets a warning first on any other model.
    const active = await activeModel();
    const fit = modelFit(site.snapshot.modelPolicy, active);
    if (fit.fit === "outside" && !(await new Promise<boolean>((resolve) => setModelAsk({ tested: fit.tested, active, resolve })))) {
      setLive({ running: false, steps: [], result: { outcome: "failed", reason: "model_declined", reply: null } });
      return;
    }
    if (!(await ask(site.origin, "run its agents in your browser for a live test"))) {
      setLive({ running: false, steps: [], result: { outcome: "failed", reason: "consent_denied", reply: null } });
      return;
    }
    setLive({ running: true, steps: [] });
    // The site must still serve the network that was imported before it runs (redirects and other origins ask first).
    const runtime = await loadRuntimeModules();
    const base = site.networkUrl.slice(0, site.networkUrl.lastIndexOf("/"));
    const pre = await preflightLiveTest({ base, networkName: site.networkName, networkHash: site.networkHash }, { inspect: (input) => inspectSite(input, { runtime, ask }) });
    if (!pre.ok) {
      setLive({ running: false, steps: [], result: { outcome: "failed", reason: pre.reason, reply: null } });
      return;
    }
    const result = await runLiveTest(site.networkUrl, {
      createEngine: createBrowserEngine,
      ask,
      onStep: (s: Step) => setLive((l) => ({ ...l, steps: [...l.steps, s] })),
    });
    setLive({ running: false, steps: result.steps, result: { ...result, ran: true } });
    const saved = await fetch(`/api/sites/${site.id}/tests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ outcome: result.outcome, reason: result.reason, steps: result.steps, startedAt: result.startedAt, endedAt: result.endedAt }),
    }).catch(() => null);
    if (!saved?.ok) setLive((l) => ({ ...l, saveError: true }));
    await load();
  }

  // Ownership proof: get this workspace's code, then ask W3GENT's server to read the site's file.
  async function verify(site: Site, step: "verify" | "verify/check") {
    setVerifyBusy(true);
    setVerifyError(null);
    const r = await fetch(`/api/sites/${site.id}/${step}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (!r?.ok) setVerifyError(reasonSentence(data?.reason || "backend_unavailable"));
    setVerifyBusy(false);
    await load();
  }

  // A public, read-only link to the latest saved test's report; a new link replaces the old one.
  async function shareReport(testId: string, stop = false) {
    const r = await fetch(`/api/tests/${testId}/share`, { method: stop ? "DELETE" : "POST", headers: { "content-type": "application/json" }, body: stop ? undefined : "{}" }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (!r?.ok) return setShare({ testId, link: null, error: reasonSentence(data?.reason || "backend_unavailable") });
    setShare({ testId, link: stop ? null : `${location.origin}/report/${data.token}` });
    await load();
  }

  async function remove(site: Site) {
    setConfirmRemove(false);
    await fetch(`/api/sites/${site.id}`, { method: "DELETE" });
    router.push("/app/sites");
  }

  if (detail === null) return <p role="status" className="text-sm text-muted">Loading site…</p>;
  if (detail === "missing") return <p className="text-sm text-muted">This site isn&apos;t in your workspace.</p>;
  if (detail === "error") return <p role="alert" className="text-sm text-muted">This site couldn&apos;t be loaded right now. Try again in a moment.</p>;
  const { site, tests, connections, verification } = detail;
  const s = site.snapshot;
  // The report follows the latest finished test: the one just run, else the newest saved one.
  // A declined or blocked run never started, so it doesn't replace the last saved test.
  const latest = live.result?.ran && !live.running ? { outcome: live.result.outcome, reason: live.result.reason, steps: live.steps } : tests[0] || null;
  const report = conformanceReport({ origin: site.origin, snapshot: s, test: latest });

  return (
    <div className="space-y-6">
      {dialog}
      {modelAsk ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="model-title" className="w-full max-w-md space-y-4 rounded-xl border border-divider bg-surface p-5 text-sm">
            <h2 id="model-title" className="text-base font-semibold">
              Different model
            </h2>
            <p>
              This site says it was tested with {modelAsk.tested.join(", ")}. You&apos;re using {modelAsk.active}. Results may differ.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => (modelAsk.resolve(false), setModelAsk(null))} className="rounded-md border border-divider px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-vermilion">
                Cancel
              </button>
              <button type="button" onClick={() => (modelAsk.resolve(true), setModelAsk(null))} className="rounded-md bg-vermilion px-3 py-2 font-medium text-charcoal outline-none focus-visible:ring-2 focus-visible:ring-ivory">
                Run anyway
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <header className="space-y-1">
        <h1 className="break-all font-mono text-2xl font-semibold tracking-tight">{site.networkName}</h1>
        <p className="text-sm text-muted">{s.description}</p>
        <p className="text-sm">
          Status: <span data-testid="site-status" className="font-medium">{site.status}</span> ·{" "}
          <span data-testid="owner-badge">{verification?.status === "verified" ? "verified owner" : "not verified"}</span>
        </p>
      </header>

      <section className="grid gap-2 rounded-lg border border-divider bg-surface p-4 text-xs sm:grid-cols-2">
        <div>
          <span className="text-muted">Network URL</span>
          <p className="break-all font-mono">{site.networkUrl}</p>
        </div>
        <div>
          <span className="text-muted">Read</span>
          <p>{new Date(site.fetchedAt).toLocaleString()} · observed by this browser</p>
        </div>
      </section>

      <TrustCard
        snapshot={s}
        verification={verification}
        fetchedAt={site.fetchedAt}
        hashes={{ manifest: site.manifestHash, network: site.networkHash }}
        busy={verifyBusy}
        onVerify={() => void verify(site, "verify")}
        onCheck={() => void verify(site, "verify/check")}
        nanda={nandaFlags.get(site.origin) ?? null}
        agentPackage={packages.find((p) => p.origin === site.origin) ?? null}
        reuseDeclaration={declarationStatus(caps)}
      />
      {verifyError ? <p role="alert" className="text-sm text-vermilion">{verifyError}</p> : null}


      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Agents</h2>
        <ul className="space-y-1 text-sm">
          {s.agents.map((a) => (
            <li key={a.name}>
              <span className="font-mono">{a.name}</span> <span className="text-muted">— {a.description}</span>
            </li>
          ))}
        </ul>
        <SiteGraph snapshot={s} />
      </section>

      <section className="space-y-3 rounded-lg border border-divider bg-surface p-4 text-sm">
        <h2 className="font-semibold">Live test</h2>
        <p className="text-muted">Runs this site&apos;s agents once in your browser with a short question, on your active AI model. W3GENT asks before contacting each site involved.</p>
        <p className="text-xs text-muted">
          <span data-testid="limits-line">{limitsLine()}</span> W3GENT stops a live test sooner, after 60 seconds.
        </p>
        <button type="button" disabled={live.running} onClick={() => void runTest(site)} className="rounded-md bg-vermilion px-3 py-1.5 font-medium text-charcoal outline-none focus-visible:ring-2 focus-visible:ring-ivory disabled:opacity-50">
          {live.running ? "Running…" : "Run live test"}
        </button>
        {live.result ? (
          <div data-testid="live-test-outcome" role="status" className="space-y-1">
            {live.result.outcome === "passed" ? (
              <p>Live test passed.</p>
            ) : (
              <p>
                Live test failed: {reasonSentence(live.result.reason || "unknown")} <span className="font-mono text-xs text-muted">({live.result.reason})</span>
              </p>
            )}
            {live.result.reply ? <p className="text-muted">Its answer: {live.result.reply}</p> : null}
            {live.saveError ? <p role="alert" className="text-vermilion">This result couldn&apos;t be saved to your workspace, so the site&apos;s status didn&apos;t change.</p> : null}
          </div>
        ) : null}
        <TestTrace steps={live.steps} />
      </section>

      <ListingPanel siteId={site.id} listing={detail.listing} verified={verification?.status === "verified"} onChanged={() => void load()} />

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Capabilities</h2>
        <CapabilityList site={site} caps={caps} ask={ask} onChanged={() => void loadCaps()} />
        <p className="text-xs text-muted">
          Shares you make appear on the <a href="/app/capabilities#shares" className="underline">Capabilities</a> page.
        </p>
      </section>
      {verification?.status === "verified" ? <SiteSharesPanel siteId={site.id} /> : null}

      <ConformanceReport report={report} />
      {tests.length ? (
        <section className="space-y-2 text-sm">
          <h2 className="font-semibold">Saved tests</h2>
          <ul className="space-y-2">
            {tests.map((t) => {
              const isShared = Boolean(t.shared);
              const link = share?.testId === t.id ? share.link : null;
              return (
                <li key={t.id} data-testid="saved-test" className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs">
                      {new Date(t.endedAt).toLocaleString()} · {t.outcome}
                      {t.reason ? ` (${t.reason})` : ""}
                      {isShared ? " · shared" : ""}
                    </span>
                    <button type="button" disabled={live.running} onClick={() => void shareReport(t.id)} className="rounded-md border border-divider px-2 py-1 text-xs hover:border-vermilion">
                      {isShared ? "Make a new link" : "Share report"}
                    </button>
                    {isShared ? (
                      <button type="button" onClick={() => void shareReport(t.id, true)} className="rounded-md border border-divider px-2 py-1 text-xs hover:border-vermilion">
                        Stop sharing
                      </button>
                    ) : null}
                  </div>
                  {link ? (
                    <p>
                      <span className="text-muted">Anyone with this link can read this test&apos;s report (no workspace data):</span>{" "}
                      <a data-testid="share-link" href={link} className="break-all font-mono text-xs text-vermilion underline underline-offset-4">
                        {link}
                      </a>
                    </p>
                  ) : null}
                  {share?.testId === t.id && share.error ? <p role="alert" className="text-vermilion">{share.error}</p> : null}
                  {share?.testId === t.id && !share.link && !share.error ? <p role="status" className="text-muted">Sharing stopped. The old link no longer works.</p> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <ConnectionPanel site={site} sites={sites} connections={connections} onChanged={() => void load()} />

      <section className="text-sm">
        <button type="button" onClick={() => setConfirmRemove(true)} className="rounded-md border border-divider px-3 py-1.5 text-muted hover:border-vermilion hover:text-ivory">
          Remove site
        </button>
        {confirmRemove ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div role="dialog" aria-modal="true" aria-labelledby="rm-site" className="w-full max-w-md space-y-4 rounded-xl border border-divider bg-surface p-5">
              <h3 id="rm-site" className="font-semibold">
                Remove {site.networkName}?
              </h3>
              <p className="text-muted">This removes it from your workspace with its tests and connections. The site itself is unchanged.</p>
              <div className="flex justify-end gap-2">
                <button type="button" autoFocus onClick={() => setConfirmRemove(false)} className="rounded-md border border-divider px-3 py-2">
                  Cancel
                </button>
                <button type="button" onClick={() => void remove(site)} className="rounded-md bg-vermilion px-3 py-2 font-medium text-charcoal">
                  Remove
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
