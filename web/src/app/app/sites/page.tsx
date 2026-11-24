"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";

type Site = { id: string; networkName: string; origin: string; status: string; source: string; fetchedAt: string };

export default function Sites() {
  const ws = useWorkspace();
  const [sites, setSites] = useState<Site[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (ws.status !== "ready") return;
    fetch("/api/sites", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setSites(Array.isArray(d?.sites) ? d.sites : []))
      .catch(() => setFailed(true));
  }, [ws.status]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Sites</h1>
      {ws.status !== "ready" ? (
        <p role="status" className="rounded-lg border border-divider bg-surface p-4 text-sm text-muted">{STATUS_MESSAGES[ws.status]}</p>
      ) : failed ? (
        <p role="alert" className="rounded-lg border border-divider bg-surface p-4 text-sm text-muted">Sites couldn&apos;t be loaded right now. Try again in a moment.</p>
      ) : sites === null ? (
        <p role="status" className="text-sm text-muted">Loading sites…</p>
      ) : sites.length === 0 ? (
        <p className="text-sm text-muted">
          No sites yet. <Link className="text-vermilion underline underline-offset-4" href="/app/discover">Discover an agentic site</Link> to add one.
        </p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-2 pr-3 font-normal">Network</th>
              <th className="py-2 pr-3 font-normal">Origin</th>
              <th className="py-2 pr-3 font-normal">Status</th>
              <th className="py-2 pr-3 font-normal">Source</th>
              <th className="py-2 font-normal">Read</th>
            </tr>
          </thead>
          <tbody>
            {sites.map((s) => (
              <tr key={s.id} className="border-t border-divider">
                <td className="py-2 pr-3 font-mono">
                  <Link className="text-vermilion underline-offset-4 hover:underline" href={`/app/sites/${s.id}`}>
                    {s.networkName}
                  </Link>
                </td>
                <td className="break-all py-2 pr-3 font-mono text-xs text-muted">{s.origin}</td>
                <td className="py-2 pr-3">{s.status}</td>
                <td className="py-2 pr-3 text-muted">{s.source}</td>
                <td className="py-2 text-xs text-muted">{new Date(s.fetchedAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
