"use client";
import Link from "next/link";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";

const PUBLIC_FILES = [
  { href: "/agent-manifest.json", label: "agent-manifest.json" },
  { href: "/w3gent.network.json", label: "w3gent.network.json" },
  { href: "/links.json", label: "links.json" },
];

export default function Overview() {
  const ws = useWorkspace();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
      {ws.status !== "ready" ? (
        <p role="status" className="rounded-lg border border-divider bg-surface p-4 text-sm text-muted">
          {STATUS_MESSAGES[ws.status]}
        </p>
      ) : (
        <dl className="grid gap-3 rounded-lg border border-divider bg-surface p-4 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
          <div>
            <dt className="text-muted">Workspace</dt>
            <dd className="break-all font-mono" data-testid="workspace-id">{ws.workspace!.id}</dd>
          </div>
          <div>
            <dt className="text-muted">Created</dt>
            <dd>{new Date(ws.workspace!.createdAt).toLocaleString()}</dd>
          </div>
          <div>
            <dt className="text-muted">Activity entries</dt>
            <dd>{ws.counts!.activity}</dd>
          </div>
          <div>
            <dt className="text-muted">Sites</dt>
            <dd data-testid="count-sites">{ws.counts!.sites ?? 0}</dd>
          </div>
          <div>
            <dt className="text-muted">Live tests</dt>
            <dd data-testid="count-tests">{ws.counts!.tests ?? 0}</dd>
          </div>
          <div>
            <dt className="text-muted">Connections</dt>
            <dd data-testid="count-connections">{ws.counts!.connections ?? 0}</dd>
          </div>
        </dl>
      )}
      <section className="space-y-2 text-sm text-muted">
        <p>This workspace belongs to this browser only. Ask the W3GENT agent about it: it reads the same records you see here.</p>
        <p>
          <a className="text-vermilion underline underline-offset-4" href="/app/discover">Discover</a> agentic sites to import, test and connect, then turn what a site allows into a share link or embed on{" "}
          <a className="text-vermilion underline underline-offset-4" href="/app/capabilities">Capabilities</a>, and watch a public condition a site declares on{" "}
          <Link className="text-vermilion underline underline-offset-4" href="/app/watches">Watches</Link>: W3GENT checks it while you&apos;re away and asks you before anything happens.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">W3GENT&apos;s public agent files</h2>
        <ul className="space-y-1 font-mono text-sm">
          {PUBLIC_FILES.map((f) => (
            <li key={f.href}>
              <a className="text-vermilion underline-offset-4 hover:underline" href={f.href}>
                {f.label}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
