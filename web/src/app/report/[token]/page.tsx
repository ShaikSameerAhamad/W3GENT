"use client";
// Plain links to the app: a full load gives it the app's own security policy, not this page's stricter one.
import { HOME } from "@/lib/app/routes.js";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import TrustCard, { type Verification } from "@/components/app/TrustCard";
import ConformanceReport from "@/components/app/ConformanceReport";
import TestTrace, { type Step } from "@/components/app/TestTrace";
import { conformanceReport } from "@/lib/agentic/conformance.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import type { Snapshot } from "@/lib/agentic/snapshot.js";

type Report = {
  networkUrl: string;
  networkName: string;
  origin: string;
  snapshot: Snapshot | null;
  test: { outcome: "passed" | "failed"; reason: string | null; steps: Step[]; startedAt: string; endedAt: string };
  verification: Pick<Verification, "status" | "verifiedAt"> | null;
};

// A shared, read-only conformance report. It needs no workspace: it shows only the site's public
// data and one test's sanitized steps, and stops working when its owner stops sharing it.
export default function SharedReport() {
  const { token } = useParams<{ token: string }>();
  const [state, setState] = useState<Report | "loading" | "gone" | "error">("loading");

  useEffect(() => {
    void (async () => {
      const r = await fetch(`/api/reports/${encodeURIComponent(token)}`, { cache: "no-store" }).catch(() => null);
      if (!r) return setState("error");
      if (r.status === 404) return setState("gone");
      const data = await r.json().catch(() => null);
      setState(r.ok && data?.ok ? data.report : "error");
    })();
  }, [token]);

  return (
    <div className="min-h-screen bg-charcoal text-ivory">
      <header className="flex items-center justify-between border-b border-divider px-5 py-3">
        <a href={HOME} className="flex items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-vermilion">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/icon-colour-on-dark.svg" alt="" width={24} height={24} />
          <span className="font-semibold tracking-tight">W3GENT</span>
        </a>
        <span className="font-mono text-xs text-muted">Shared report · read only</span>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-5 py-6">
        {state === "loading" ? <p role="status" className="text-sm text-muted">Loading report…</p> : null}
        {state === "gone" ? <p role="alert" className="text-sm">This report link no longer works.</p> : null}
        {state === "error" ? <p role="alert" className="text-sm text-muted">This report couldn&apos;t be loaded right now. Try again in a moment.</p> : null}
        {typeof state === "object" ? (
          <>
            <header className="space-y-1">
              <h1 className="break-all font-mono text-2xl font-semibold tracking-tight">{state.networkName}</h1>
              <p className="break-all font-mono text-xs text-muted">{state.networkUrl}</p>
              <p className="text-sm">
                Live test {state.test.outcome}
                {state.test.reason ? `: ${reasonSentence(state.test.reason)}` : "."} · {new Date(state.test.endedAt).toLocaleString()} · run in a visitor&apos;s browser by W3GENT
              </p>
              <p className="text-xs text-muted">W3GENT&apos;s server checked only the owner verification. The site&apos;s files and the test were read and run in the sharer&apos;s browser and reported to W3GENT.</p>
            </header>
            {state.snapshot ? (
              <>
                <ConformanceReport report={conformanceReport({ origin: state.origin, snapshot: state.snapshot, test: state.test, viewer: "shared" })} />
                <TrustCard shared snapshot={state.snapshot} verification={state.verification ? { ...state.verification, code: "", url: "", checkedAt: null, lastReason: null } : null} />
              </>
            ) : (
              <p className="text-sm text-muted">The site&apos;s files have been read again since this older test, so only the test itself is shown.</p>
            )}
            <TestTrace steps={state.test.steps} />
          </>
        ) : null}
      </main>
    </div>
  );
}
