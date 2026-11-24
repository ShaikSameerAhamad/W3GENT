"use client";
import { useEffect, useState } from "react";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";

type Item = { id: number; kind: string; detail: Record<string, unknown>; at: string };

export default function Activity() {
  const ws = useWorkspace();
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (ws.status !== "ready") return;
    fetch("/api/activity?limit=100", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("activity " + r.status))))
      .then((d) => {
        if (!Array.isArray(d?.items)) throw new Error("bad activity");
        setItems(d.items);
      })
      .catch(() => setFailed(true));
  }, [ws.status]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
      {ws.status !== "ready" ? (
        <p role="status" className="rounded-lg border border-divider bg-surface p-4 text-sm text-muted">
          {STATUS_MESSAGES[ws.status]}
        </p>
      ) : failed ? (
        <p role="alert" className="rounded-lg border border-divider bg-surface p-4 text-sm text-muted">
          Activity couldn&apos;t be loaded right now. Try again in a moment.
        </p>
      ) : items === null ? (
        <p role="status" className="text-sm text-muted">Loading activity…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted">Nothing has happened in this workspace yet.</p>
      ) : (
        <ol className="divide-y divide-divider rounded-lg border border-divider bg-surface text-sm">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
              <span className="font-mono">{item.kind}</span>
              <time className="text-muted" dateTime={item.at}>
                {new Date(item.at).toLocaleString()}
              </time>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
