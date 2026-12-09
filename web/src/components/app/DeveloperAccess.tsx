"use client";
// W3GENT Events: this workspace's API keys, connected apps and webhooks. A key is shown once.
// Revoking a key or an app also ends the webhooks it made.
import { useCallback, useEffect, useState } from "react";
import Skeleton from "@/components/app/Skeleton";

type Cred = { id: string; name: string; created_at: string; last_used_day: string | null; subscriptions: number };
type Sub = { id: string; credential: string; name: string; url_host: string; expires_at: string; last_result: string | null; last_at: string | null; ended_reason: string | null };
type Data = { keys: Cred[]; apps: Cred[]; subscriptions: Sub[] };

const ENDED: Record<string, string> = { declaration_changed: "the site no longer declares this feed", declaration_invalid: "the site's file failed its check", site_hidden: "the site was hidden", site_unlisted: "the site is no longer listed", secret_unreadable: "W3GENT couldn't read its secret; subscribe again" };
const day = (iso: string) => new Date(iso).toLocaleDateString();
const result = (s: Sub) => (s.ended_reason ? `Ended: ${ENDED[s.ended_reason] ?? s.ended_reason}` : s.last_result === "verified" ? "Verified, nothing sent yet" : s.last_result ? `Last: ${s.last_result}` : "Nothing sent yet");

export default function DeveloperAccess() {
  const [data, setData] = useState<Data | null>(null);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<{ name: string; key: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch("/api/events/credentials", { cache: "no-store" }).catch(() => null);
    setData(r?.ok ? await r.json() : { keys: [], apps: [], subscriptions: [] });
  }, []);
  useEffect(() => void load(), [load]);

  const create = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setNote(null);
    const r = await fetch("/api/events/keys", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: name.trim() }) }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    setBusy(false);
    if (!r?.ok) return setNote(d?.reason === "key_limit" ? "You have 5 keys, the most a workspace can have. Revoke one first." : "The key wasn't made. Try again in a moment.");
    setFresh({ name: name.trim(), key: d.key });
    setName("");
    void load();
  };
  const revoke = async (c: Cred, what: string) => {
    const also = c.subscriptions ? ` This also ends ${c.subscriptions} webhook${c.subscriptions === 1 ? "" : "s"}.` : "";
    if (!window.confirm(`${what} "${c.name}"?${also}`)) return;
    await fetch(`/api/events/credentials/${c.id}`, { method: "DELETE" }).catch(() => null);
    if (fresh && data?.keys.find((k) => k.id === c.id)?.name === fresh.name) setFresh(null);
    void load();
  };
  const drop = async (s: Sub) => {
    if (!window.confirm(`Delete the webhook to ${s.url_host}?`)) return;
    await fetch(`/api/events/subscriptions/${s.id}`, { method: "DELETE" }).catch(() => null);
    void load();
  };

  return (
    <section id="developer-access" data-testid="developer-access" className="ws-panel scroll-mt-4 space-y-4 p-5 text-sm">
      <h2 className="text-[15px] font-semibold">Developer access</h2>
      <p className="text-dim">
        Let your own agents hear when sites change, through W3GENT&apos;s MCP Events at <span className="font-mono">/mcp</span>. Polling needs nothing; webhooks need a key, or an app you connect with OAuth (such as ChatGPT). See Docs, Events.
      </p>
      {!data ? (
        <Skeleton lines={3} />
      ) : (
        <>
          <div className="space-y-2">
            <h3 className="font-medium">API keys</h3>
            <div className="flex flex-wrap gap-2">
              <label className="sr-only" htmlFor="key-name">Key name</label>
              <input id="key-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Name, for example my-bot" className="flex-1 basis-48 rounded-md border border-divider bg-charcoal px-2 py-1.5" />
              <button type="button" className="ws-btn" disabled={busy || !name.trim()} onClick={() => void create()}>
                Create key
              </button>
            </div>
            {fresh ? (
              <div data-testid="new-key" role="status" className="space-y-1 rounded border border-ember/40 p-3">
                <p>
                  Your key for <strong>{fresh.name}</strong>. You won&apos;t see this again.
                </p>
                <div className="flex gap-2">
                  <code data-testid="new-key-value" className="flex-1 break-all font-mono text-[13px]">{fresh.key}</code>
                  <button type="button" className="ws-ghost" onClick={() => void navigator.clipboard?.writeText(fresh.key).then(() => setNote("Copied."))}>
                    Copy
                  </button>
                </div>
                <p className="text-xs text-muted">Send it as <span className="font-mono">Authorization: Bearer …</span> to /mcp.</p>
              </div>
            ) : null}
            {note ? <p role="status" className="text-xs">{note}</p> : null}
            <List items={data.keys} empty="No keys yet." action="Revoke" onAct={(c) => void revoke(c, "Revoke the key")} testid="key-row" />
          </div>
          <div className="space-y-2">
            <h3 className="font-medium">Connected apps</h3>
            <List items={data.apps} empty="No apps connected." action="Disconnect" onAct={(c) => void revoke(c, "Disconnect")} testid="app-row" own />
          </div>
          <div className="space-y-2">
            <h3 className="font-medium">Webhooks</h3>
            {data.subscriptions.length ? (
              <ul className="space-y-1.5">
                {data.subscriptions.map((s) => (
                  <li key={s.id} data-testid="hook-row" className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[13px]">{s.url_host}</span>
                    <span className="flex-1 text-xs text-muted">
                      {s.name} · until {day(s.expires_at)} · {result(s)}
                    </span>
                    <button type="button" className="ws-ghost" onClick={() => void drop(s)}>
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">No webhooks.</p>
            )}
          </div>
          <p className="text-xs text-faint">Keys and connections belong to this browser&apos;s workspace. Clearing the workspace ends them all.</p>
        </>
      )}
    </section>
  );
}

function List({ items, empty, action, onAct, testid, own = false }: { items: Cred[]; empty: string; action: string; onAct: (c: Cred) => void; testid: string; own?: boolean }) {
  if (!items.length) return <p className="text-muted">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {items.map((c) => (
        <li key={c.id} data-testid={testid} className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{c.name}</span>
          {own ? <span className="text-xs text-faint">(its own name)</span> : null}
          <span className="flex-1 text-xs text-muted">
            since {day(c.created_at)}
            {c.last_used_day ? ` · last used ${c.last_used_day}` : " · not used yet"}
            {c.subscriptions ? ` · ${c.subscriptions} webhook${c.subscriptions === 1 ? "" : "s"}` : ""}
          </span>
          <button type="button" className="ws-ghost" onClick={() => onAct(c)}>
            {action}
          </button>
        </li>
      ))}
    </ul>
  );
}
