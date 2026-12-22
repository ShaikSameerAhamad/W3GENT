import type { Metadata } from "next";
// Plain links to the app: a full load gives it the app's own security policy, not this page's stricter one.
import { HOME } from "@/lib/app/routes.js";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { Inter } from "next/font/google";
import { fetchPublicDashboard } from "@/server/dashboard.js";
import { healthSummary, checkTitle } from "@/lib/app/site-health.js";
import AnalyticsTiles from "@/components/site/AnalyticsTiles";
import CallsChart from "@/components/site/CallsChart";
import CallersTable from "@/components/site/CallersTable";
import { DemandList } from "@/components/site/DemandPanel";
import type { Analytics } from "@/components/app/o2-types";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
export const metadata: Metadata = { title: "Public dashboard · W3GENT", robots: { index: false, follow: false } };

const dateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : "not yet");

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${inter.variable} min-h-dvh bg-page font-ui text-ink [background-image:radial-gradient(900px_500px_at_80%_-10%,rgba(232,89,44,.08),transparent_60%)]`}>
      <header className="mx-auto flex max-w-5xl items-center gap-3 px-5 pt-6">
        <a href={HOME} className="flex items-center gap-2.5">
          <span className="ws-mark size-7 rounded-lg" aria-hidden="true" />
          <span className="text-sm font-semibold tracking-wide">W3GENT</span>
        </a>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-8">{children}</main>
    </div>
  );
}

// A site's public, read-only dashboard: its numbers for 7 days under the same floor of 3 (O2), and its
// health as W3GENT's server last checked it. Its owner turned it on; it pauses when their
// verification stops holding. No workspace data is shown.
export default async function PublicDashboard({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const h = await headers();
  const ip = String(h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "";
  const r = await fetchPublicDashboard(token, { ip });
  if (r.status === "not_found") notFound();
  if (r.status !== "ok")
    return (
      <Frame>
        <div className="ws-panel p-6 text-center">
          <h1 className="text-lg font-semibold">{r.status === "paused" ? "This dashboard is paused." : "This dashboard can't be shown right now."}</h1>
          <p className="mt-1 text-sm text-dim">{r.status === "paused" ? "Its owner's verification no longer holds. It comes back when they verify again." : "Try again in a moment."}</p>
        </div>
      </Frame>
    );

  const { site, health } = r.data;
  const a = (r.data as { analytics?: Analytics }).analytics ?? null;
  const sum = healthSummary({ filesCheck: { checks: health.checks, checkedAt: health.checkedAt } });
  const tone = sum.status === "healthy" ? "border-good/25 bg-good/10 text-good" : sum.status === "fix" ? "border-warn/25 bg-warn/10 text-warn" : "border-white/10 bg-white/[0.04] text-dim";
  return (
    <Frame>
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-[13px] text-dim">Public dashboard</p>
          <h1 data-testid="dashboard-title" className="text-[28px] font-semibold tracking-[-0.02em]">
            {site.name} on W3GENT
          </h1>
          <p className="truncate text-[13px] text-faint">{site.origin}</p>
        </div>
        <span data-testid="dashboard-pill" className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${tone}`}>
          <span className="size-[7px] rounded-full bg-current" aria-hidden="true" />
          {sum.label}
        </span>
      </div>
      {site.description ? <p className="mb-5 max-w-2xl text-sm leading-relaxed text-dim">{site.description}</p> : null}
      {a ? (
        <div className="mb-6 space-y-4">
          <AnalyticsTiles a={a} base={null} />
          <CallsChart a={a} />
          <div className="grid gap-4 tab:grid-cols-2">
            <section className="ws-panel p-5">
              <h2 className="mb-1 text-[15px] font-semibold">Who&apos;s waiting</h2>
              {a.waiting.rootOnly ? <p className="text-sm text-dim">Who&apos;s waiting is shown for sites at the root of their origin, because watch feeds are declared per origin.</p> : <DemandList items={a.waiting.items} hiddenItems={a.waiting.hiddenItems} limit={5} />}
              <p className="mt-2 text-[11px] text-faint">Items with fewer than 3 watchers stay private.</p>
            </section>
            <section className="ws-panel p-5">
              <h2 className="mb-2 text-[15px] font-semibold">Who called</h2>
              <CallersTable a={a} limit={5} />
            </section>
          </div>
          <h2 className="pt-2 text-[15px] font-semibold">Health</h2>
        </div>
      ) : null}
      <div className="grid gap-3 tab:grid-cols-3">
        {[
          { k: "Files other sites read", v: sum.status === "unchecked" ? "Not checked yet" : `${sum.passed} of ${sum.total} pass` },
          { k: "Owner", v: health.verified ? "Verified" : "Not verified" },
          { k: "Open index", v: health.listed ? "Listed" : "Not listed" },
        ].map((x) => (
          <div key={x.k} className="ws-panel p-4">
            <p className="text-xs text-faint">{x.k}</p>
            <p className="mt-1.5 text-lg font-semibold">{x.v}</p>
          </div>
        ))}
      </div>
      {health.checks.length ? (
        <section className="ws-panel mt-4 p-5">
          <h2 className="mb-2 text-[15px] font-semibold">The checks</h2>
          <ul className="divide-y divide-line text-sm">
            {health.checks.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2.5">
                <span className={`size-2 shrink-0 rounded-full ${c.status === "passed" ? "bg-good" : c.detail === "not checked" ? "bg-white/25" : "bg-warn"}`} aria-hidden="true" />
                <span className="flex-1">{checkTitle(c.id)}</span>
                <span className="text-xs text-faint">{c.status === "passed" ? "passes" : c.detail}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="mt-5 text-xs text-faint">Checked by W3GENT&apos;s server on {dateTime(health.checkedAt)}. W3GENT checks files; it doesn&apos;t vouch for the site.</p>
      <p className="mt-6 text-sm">
        <a href={HOME} className="text-ember hover:text-[#ffb08f]">
          See your own site on W3GENT
        </a>
      </p>
    </Frame>
  );
}
