"use client";
import { useState } from "react";
import { useSite } from "@/components/site/SiteProvider";
import { reasonSentence } from "@/components/app/importSite";

// Health → Public dashboard: a verified owner turns on a read-only link to the site's health.
// The link is shown once when it's made (only its hash is stored); a new one replaces the old.
export default function DashboardToggle() {
  const { id, detail, load } = useSite();
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  if (!detail || typeof detail !== "object") return null;
  const on = Boolean(detail.dashboard?.on);

  async function call(method: "POST" | "DELETE") {
    setBusy(true);
    setError(null);
    setCopied(false);
    const r = await fetch(`/api/sites/${id}/dashboard`, { method, headers: { "content-type": "application/json" }, body: method === "POST" ? "{}" : undefined }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (!r?.ok) setError(reasonSentence(data?.reason || "backend_unavailable"));
    else setLink(method === "POST" ? location.origin + data.url : null);
    setBusy(false);
    await load();
  }

  return (
    <div className="space-y-3">
      <p className="text-dim">Anyone with the link sees this site&apos;s health: its file checks, ownership and listing. Never your workspace. Off by default.</p>
      {link ? (
        <div className="flex flex-wrap gap-2">
          <input readOnly value={link} aria-label="Dashboard link" data-testid="dashboard-link" className="min-w-0 flex-1 basis-64 rounded-[10px] border border-line bg-well px-3 py-2 font-mono text-xs text-ink" onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className="ws-ghost" onClick={() => void navigator.clipboard?.writeText(link).then(() => setCopied(true))}>
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      ) : on ? (
        <p className="text-xs text-faint">On since {new Date(detail.dashboard!.createdAt).toLocaleDateString()}. Make a new link to see it again; the old one stops working.</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="ws-btn" disabled={busy} onClick={() => void call("POST")}>
          {on ? "Make a new link" : "Turn on"}
        </button>
        {on ? (
          <button type="button" className="ws-ghost" disabled={busy} onClick={() => void call("DELETE")}>
            Turn off
          </button>
        ) : null}
      </div>
      {error ? <p role="alert" className="text-warn">{error}</p> : null}
    </div>
  );
}
