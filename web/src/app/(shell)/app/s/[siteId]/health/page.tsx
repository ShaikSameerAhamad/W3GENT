"use client";
import { siteDisplayName } from "@/lib/app/site-name.js";
import KitDrift from "@/components/site/KitDrift";
import { useEffect, useRef, useState } from "react";
import { useSite } from "@/components/site/SiteProvider";
import SiteHeader from "@/components/site/SiteHeader";
import Skeleton from "@/components/app/Skeleton";
import TrustCard from "@/components/app/TrustCard";
import ListingPanel from "@/components/app/ListingPanel";
import ConformanceReport from "@/components/app/ConformanceReport";
import SiteGraph from "@/components/app/SiteGraph";
import TestTrace from "@/components/app/TestTrace";
import ConnectionPanel from "@/components/app/ConnectionPanel";
import { VerifyCard } from "@/components/site/OverviewParts";
import DashboardToggle from "@/components/site/DashboardToggle";
import { reasonSentence, importSite } from "@/components/app/importSite";
import { useChangeReview } from "@/components/app/ChangeReview";
import { healthSummary, checkTitle, CHECK_FIXES } from "@/lib/app/site-health.js";
import { conformanceReport } from "@/lib/agentic/conformance.js";
import { declarationStatus } from "@/lib/agentic/capture.js";
import { limitsLine } from "@/lib/agentic/limits-line.js";
import { IconCheck } from "@/components/shell/icons";

type State = "good" | "fix" | "idle";
const DOT: Record<State, string> = { good: "bg-good", fix: "bg-warn", idle: "bg-white/25" };

// One collapsible Health row: a status dot and a one-line state, open when it needs attention or
// when the page was opened at its anchor.
function Section({ id, title, state, summary, open, testid, children }: { id: string; title: string; state: State; summary: string; open: boolean; testid?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement | null>(null);
  // Opened by what needs attention when the page loads; after that only the person opens or closes it.
  const initial = useRef(open);
  useEffect(() => {
    if (location.hash === "#" + id && ref.current) {
      ref.current.open = true;
      ref.current.scrollIntoView({ block: "start" });
    }
  }, [id]);
  return (
    <details ref={ref} id={id} open={initial.current} className="group ws-panel scroll-mt-4 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4">
        <span className={`size-2.5 shrink-0 rounded-full ${DOT[state]}`} aria-hidden="true" />
        <span className="flex-1 text-[15px] font-medium text-ink">{title}</span>
        <span data-testid={testid} className="text-right text-xs text-faint">{summary}</span>
        <span className="text-faint transition-transform group-open:rotate-180" aria-hidden="true">
          ⌄
        </span>
      </summary>
      <div className="space-y-4 border-t border-line px-5 py-4 text-sm">{children}</div>
    </details>
  );
}

// Sections that need fixing come first, in the page itself (not only visually); the rest keep their order.
function fixFirst(els: (React.ReactElement<{ state: State }> | null)[]) {
  const list = els.filter((e): e is React.ReactElement<{ state: State }> => e !== null);
  return [...list.filter((e) => e.props.state === "fix"), ...list.filter((e) => e.props.state !== "fix")];
}

export default function SiteHealth() {
  const { detail, caps, packages, nanda, fileCheck, checkFiles, live, runTest, verifyBusy, verifyError, load, remove, ask, workspaceSites } = useSite();
  const { review, dialog: changeDialog } = useChangeReview();
  const [share, setShare] = useState<{ testId: string; link: string | null; error?: string } | null>(null);
  const [reread, setReread] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  if (!detail || typeof detail !== "object")
    return (
      <div className="space-y-4">
        <SiteHeader title="Health" help="your-site" />
        <div className="ws-panel p-5">
          <Skeleton lines={6} />
        </div>
      </div>
    );

  const { site, tests, connections, verification } = detail;
  const h = healthSummary({ filesCheck: site.filesCheck });
  const latest = live.result?.ran && !live.running ? { outcome: live.result.outcome, reason: live.result.reason, steps: live.steps } : tests[0] || null;
  const report = conformanceReport({ origin: site.origin, snapshot: site.snapshot, test: latest });
  const verified = verification?.status === "verified";
  const listed = detail.listing?.status === "listed";
  // Verified: the listing is the next step, opened in place.
  const openListing = () => {
    const d = document.getElementById("listing") as HTMLDetailsElement | null;
    if (!d) return;
    d.open = true;
    d.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const checks = site.filesCheck?.checks ?? [];

  async function shareReport(testId: string, stop = false) {
    const r = await fetch(`/api/tests/${testId}/share`, { method: stop ? "DELETE" : "POST", headers: { "content-type": "application/json" }, body: stop ? undefined : "{}" }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (!r?.ok) return setShare({ testId, link: null, error: reasonSentence(data?.reason || "backend_unavailable") });
    setShare({ testId, link: stop ? null : `${location.origin}/report/${data.token}` });
    await load();
  }
  async function rereadFiles() {
    setReread("Reading…");
    const r = await importSite(site.networkUrl, { ask, source: "url", review }).catch(() => ({ ok: false as const, reason: "unknown" }));
    setReread(r.ok ? "Up to date." : reasonSentence(r.reason));
    await load();
  }

  return (
    <div className="space-y-3">
      {changeDialog}
      <SiteHeader title="Health" help="your-site" />

      <KitDrift siteId={detail.site.id} />

      {fixFirst([
      <Section key="checks" id="checks" title="Files other sites read" state={h.status === "healthy" ? "good" : h.status === "fix" ? "fix" : "idle"} summary={h.status === "unchecked" ? "Not checked yet" : `${h.passed} of ${h.total} pass`} open={h.status !== "healthy"}>
        <ul className="divide-y divide-line">
          {checks.map((c) => (
            <li key={c.id} className="flex gap-3 py-2.5">
              <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${c.status === "passed" ? "bg-good/15 text-good" : c.detail === "not checked" ? "bg-white/[0.06] text-faint" : "bg-warn/15 text-warn"}`} aria-hidden="true">
                {c.status === "passed" ? <IconCheck size={12} /> : c.detail === "not checked" ? "·" : "!"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-ink">{checkTitle(c.id)}</span>
                <span className="block text-xs text-faint">{c.detail}</span>
                {c.status !== "passed" && c.detail !== "not checked" ? <span className="mt-1 block text-xs text-dim">{CHECK_FIXES[c.id]}</span> : null}
              </span>
            </li>
          ))}
        </ul>
        {fileCheck.error ? <p role="alert" className="text-xs text-warn">{fileCheck.error}</p> : null}
        <button type="button" className="ws-ghost" disabled={fileCheck.busy} onClick={() => void checkFiles()}>
          {fileCheck.busy ? "Checking…" : "Check again"}
        </button>
      </Section>,

      <Section key="verify" id="verify" title="Ownership" state={verified ? "good" : "idle"} summary={verified ? "Verified" : "Not verified"} open={!verified} testid="owner-badge">
        {verified ? (
          <>
            <p className="text-dim">You proved you run this site{verification?.verifiedAt ? ` on ${new Date(verification.verifiedAt).toLocaleDateString()}` : ""}. Keep the file published: W3GENT reads it again when you check, every day while the site is listed, and before its public dashboard calls it verified.</p>
            <button type="button" className={listed ? "ws-ghost" : "ws-btn"} onClick={openListing}>
              {listed ? "See the public listing" : "Next: list it publicly"}
            </button>
          </>
        ) : (
          // Inside the Ownership section, which already carries the #verify anchor.
          <VerifyCard anchor={false} />
        )}
      </Section>,

      <Section key="listing" id="listing" title="Open index listing" state={listed ? "good" : "idle"} summary={listed ? "Listed" : "Not listed"} open={false}>
        <ListingPanel siteId={site.id} listing={detail.listing} verified={verified} onChanged={() => void load()} />
      </Section>,

      <Section key="package" id="package" title="Trust card and agent package" state={packages.some((p) => p.origin === site.origin && p.status === "verified") ? "good" : "idle"} summary={packages.find((p) => p.origin === site.origin)?.status ?? "No package checked"} open={false}>
        <TrustCard
          snapshot={site.snapshot}
          verification={verification}
          fetchedAt={site.fetchedAt}
          hashes={{ manifest: site.manifestHash, network: site.networkHash }}
          busy={verifyBusy}
          nanda={nanda}
          agentPackage={packages.find((p) => p.origin === site.origin) ?? null}
          reuseDeclaration={declarationStatus(caps ?? [])}
        />
        {verifyError ? <p role="alert" className="text-warn">{verifyError}</p> : null}
      </Section>,

      <Section key="network" id="network" title="Network and the full test" state={latest ? (latest.outcome === "passed" ? "good" : "fix") : "idle"} summary={latest ? `Last test ${latest.outcome}` : "Never tested"} open={!latest || latest.outcome !== "passed"}>
        <div className="space-y-2">
          <p className="text-dim">Runs this site&apos;s agents once in your browser with a short question, on your active AI model. W3GENT asks before contacting each site involved.</p>
          <p className="text-xs text-faint">
            Status: <span data-testid="site-status">{site.status}</span>
          </p>
          <p className="text-xs text-faint">
            <span data-testid="limits-line">{limitsLine()}</span> W3GENT stops a live test sooner, after 60 seconds.
          </p>
          <button type="button" disabled={live.running} onClick={() => void runTest()} className="ws-btn">
            {live.running ? "Running…" : "Run the full test"}
          </button>
          {live.result ? (
            <div data-testid="live-test-outcome" role="status" className="space-y-1">
              {live.result.outcome === "passed" ? (
                <p className="text-good">Live test passed.</p>
              ) : (
                <p>
                  Live test failed: {reasonSentence(live.result.reason || "unknown")} <span className="font-mono text-xs text-faint">({live.result.reason})</span>
                </p>
              )}
              {live.result.reply ? <p className="text-dim">Its answer: {live.result.reply}</p> : null}
              {live.saveError ? <p role="alert" className="text-warn">This result couldn&apos;t be saved to your workspace, so the site&apos;s status didn&apos;t change.</p> : null}
            </div>
          ) : null}
          <TestTrace steps={live.steps} />
        </div>
        <div className="space-y-2">
          <h3 className="text-[13px] font-semibold text-ink">Agents</h3>
          <ul className="space-y-1">
            {site.snapshot.agents.map((a) => (
              <li key={a.name}>
                <span className="font-mono text-[13px]">{a.name}</span> <span className="text-faint">· {a.description}</span>
              </li>
            ))}
          </ul>
          <SiteGraph snapshot={site.snapshot} />
        </div>
        <ConformanceReport report={report} />
        {tests.length ? (
          <div className="space-y-2">
            <h3 className="text-[13px] font-semibold text-ink">Saved tests</h3>
            <ul className="space-y-2">
              {tests.map((t) => {
                const link = share?.testId === t.id ? share.link : null;
                return (
                  <li key={t.id} data-testid="saved-test" className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-dim">
                        {new Date(t.endedAt).toLocaleString()} · {t.outcome}
                        {t.reason ? ` (${t.reason})` : ""}
                        {t.shared ? " · shared" : ""}
                      </span>
                      <button type="button" disabled={live.running} onClick={() => void shareReport(t.id)} className="ws-ghost px-2.5 py-1 text-xs">
                        {t.shared ? "Make a new link" : "Share report"}
                      </button>
                      {t.shared ? (
                        <button type="button" onClick={() => void shareReport(t.id, true)} className="ws-ghost px-2.5 py-1 text-xs">
                          Stop sharing
                        </button>
                      ) : null}
                    </div>
                    {link ? (
                      <p>
                        <span className="text-faint">Anyone with this link can read this test&apos;s report (no workspace data):</span>{" "}
                        <a data-testid="share-link" href={link} className="break-all font-mono text-xs text-ember underline underline-offset-4">
                          {link}
                        </a>
                      </p>
                    ) : null}
                    {share?.testId === t.id && share.error ? <p role="alert" className="text-warn">{share.error}</p> : null}
                    {share?.testId === t.id && !share.link && !share.error ? <p role="status" className="text-faint">Sharing stopped. The old link no longer works.</p> : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </Section>,

      <Section key="files" id="files" title="Files, connections and changes" state="idle" summary={`Read ${new Date(site.fetchedAt).toLocaleDateString()}`} open={false}>
        <dl className="grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-faint">Network URL</dt>
            <dd className="break-all font-mono text-ink">{site.networkUrl}</dd>
          </div>
          <div>
            <dt className="text-faint">Read</dt>
            <dd className="text-ink">{new Date(site.fetchedAt).toLocaleString()} · observed by this browser</dd>
          </div>
          <div>
            <dt className="text-faint">Manifest hash</dt>
            <dd className="break-all font-mono text-ink">{site.manifestHash}</dd>
          </div>
          <div>
            <dt className="text-faint">Network hash</dt>
            <dd className="break-all font-mono text-ink">{site.networkHash}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="ws-ghost" onClick={() => void rereadFiles()}>
            Re-read files
          </button>
          {reread ? <span role="status" className="text-xs text-dim">{reread}</span> : null}
        </div>
        <ConnectionPanel site={site} sites={workspaceSites} connections={connections} onChanged={() => void load()} />
      </Section>,

      verified ? (
        <Section key="dashboard" id="dashboard" title="Public dashboard" state={detail.dashboard?.on ? "good" : "idle"} summary={detail.dashboard?.on ? "On" : "Off"} open={false}>
          <DashboardToggle />
        </Section>
      ) : null,
      ])}

      <div className="px-1 pt-2">
        <button type="button" onClick={() => setConfirmRemove(true)} className="text-sm text-faint hover:text-ink">
          Remove site from this workspace
        </button>
      </div>
      {confirmRemove ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="rm-site" className="ws-panel w-full max-w-md space-y-4 p-5">
            <h3 id="rm-site" className="font-semibold">
              Remove {siteDisplayName(site)}?
            </h3>
            <p className="text-sm text-dim">This removes it from your workspace with its tests and connections. The site itself is unchanged.</p>
            <div className="flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => setConfirmRemove(false)} className="ws-ghost">
                Cancel
              </button>
              <button type="button" onClick={() => void remove()} className="ws-btn">
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
