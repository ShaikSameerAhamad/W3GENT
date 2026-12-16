"use client";
import { useEffect, useState } from "react";
import { pushState, subscribe, unsubscribe } from "@/lib/agentic/push-client.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";
import { useAsk } from "@/components/shell/AskPanel";
import ActivityLog from "@/components/app/ActivityLog";
import DeveloperAccess from "@/components/app/DeveloperAccess";
import Skeleton from "@/components/app/Skeleton";
import { siteDisplayName } from "@/lib/app/site-name.js";
import { Tabs } from "@/components/ui/Tabs";
import { InstallOffer } from "@/components/shell/InstallSupport";
import { PageHead } from "@/components/ui/Panel";

const STATE_WORDS: Record<string, string> = {
  on: "On in this browser: watch alerts arrive even when W3GENT is closed.",
  off: "Off in this browser. Alerts still show in your Inbox.",
  denied: "Blocked by this browser. Allow notifications for this site in the browser's settings, then turn them on here.",
  unsupported: "This browser can't show push notifications. Alerts still show in your Inbox.",
};
const SUBSCRIBE_WORDS: Record<string, string> = {
  denied: "The browser blocked notifications for this site.",
  dismissed: "Notifications weren't allowed, so nothing changed.",
  push_unavailable: "W3GENT's notifications aren't set up on the server right now.",
  unsupported: STATE_WORDS.unsupported,
};

// Push notifications for watches, in this browser. Email alerts aren't built: said so, no control.
function Notifications() {
  const [state, setState] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const refresh = () => void pushState(window).then(setState);
  useEffect(refresh, []);
  // Started inside the click: the browser's permission prompt needs the visitor's own gesture.
  const turnOn = () => {
    setBusy(true);
    setNote(null);
    void subscribe({ win: window }).then((r) => {
      setBusy(false);
      if (!r.ok) setNote(SUBSCRIBE_WORDS[r.reason] ?? reasonSentence(r.reason));
      refresh();
    });
  };
  const turnOff = async () => {
    setBusy(true);
    await unsubscribe({ win: window });
    setBusy(false);
    setNote(null);
    refresh();
  };
  const test = async () => {
    setBusy(true);
    const r = await fetch("/api/push/test", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    setBusy(false);
    setNote(r?.ok ? (d.sent ? `Sent to ${d.sent} browser${d.sent === 1 ? "" : "s"}.` : "No browser received it. Turn notifications off and on again.") : reasonSentence(d?.reason || "backend_unavailable"));
  };
  return (
    <section id="notifications" data-testid="notifications" className="ws-panel scroll-mt-4 space-y-3 p-5 text-sm">
      <h2 className="text-[15px] font-semibold">Notifications</h2>
      <p data-testid="push-state">{state ? STATE_WORDS[state] : "Checking…"}</p>
      <div className="flex flex-wrap gap-2">
        {state === "off" ? (
          <button type="button" disabled={busy} onClick={turnOn} className="ws-btn">
            Turn on notifications
          </button>
        ) : null}
        {state === "on" ? (
          <>
            <button type="button" disabled={busy} onClick={() => void test()} className="ws-ghost">
              Send a test notification
            </button>
            <button type="button" disabled={busy} onClick={() => void turnOff()} className="ws-ghost">
              Turn off
            </button>
          </>
        ) : null}
      </div>
      {note ? <p role="status">{note}</p> : null}
      <p className="text-xs text-muted">Notifications say what changed and when; they never reserve anything. Email alerts aren&apos;t available yet.</p>
      <OwnerAlerts />
    </section>
  );
}

type OwnedSite = { id: string; verified: boolean; ownerAlerts: boolean; networkName: string; snapshot?: { brand?: string; name?: string } };
// Owner alerts (design 7.15): at most one push a day per site you verified, bundling what's new.
function OwnerAlerts() {
  const [sites, setSites] = useState<OwnedSite[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void fetch("/api/sites", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setSites(((d?.sites as OwnedSite[]) ?? []).filter((x) => x.verified)))
      .catch(() => setSites([]));
  }, []);
  if (!sites?.length) return null;
  const set = async (site: OwnedSite, on: boolean) => {
    setError(null);
    setSites((list) => (list ?? []).map((x) => (x.id === site.id ? { ...x, ownerAlerts: on } : x)));
    const r = await fetch(`/api/sites/${site.id}/owner-alerts`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ on }) }).catch(() => null);
    if (!r?.ok) {
      setSites((list) => (list ?? []).map((x) => (x.id === site.id ? { ...x, ownerAlerts: !on } : x)));
      setError("That setting didn't save. Try again in a moment.");
    }
  };
  return (
    <div className="space-y-2 border-t border-line pt-3">
      <h3 className="font-medium">Owner alerts</h3>
      <p className="text-xs text-muted">For each site you verified: at most one notification a day, when more people wait on an item, a new site calls you, a check starts failing or your files change.</p>
      <ul className="space-y-1.5">
        {sites.map((x) => {
          const name = siteDisplayName(x as Parameters<typeof siteDisplayName>[0]);
          return (
            <li key={x.id} className="flex items-center gap-3">
              <span className="flex-1">{name}</span>
              <button
                type="button"
                role="switch"
                aria-checked={x.ownerAlerts}
                aria-label={`Owner alerts for ${name}`}
                onClick={() => void set(x, !x.ownerAlerts)}
                className={`relative h-6 w-10 rounded-full border transition-colors ${x.ownerAlerts ? "border-ember/50 bg-ember/80" : "border-line bg-well"}`}
              >
                <span className={`absolute top-0.5 size-[18px] rounded-full bg-ink transition-[left] ${x.ownerAlerts ? "left-[18px]" : "left-0.5"}`} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      {error ? <p role="alert" className="text-xs text-warn">{error}</p> : null}
    </div>
  );
}

const PUBLIC_FILES = [
  { href: "/agent-manifest.json", label: "agent-manifest.json" },
  { href: "/w3gent.network.json", label: "w3gent.network.json" },
  { href: "/links.json", label: "links.json" },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="ws-panel scroll-mt-4 space-y-3 p-5 text-sm">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

// Settings: this browser's workspace, the AI model, notifications, the activity log and W3GENT's own
// public agent files. One page; each part has an anchor other pages link to.
const TABS = [
  { key: "workspace", label: "Workspace" },
  { key: "notifications", label: "Notifications" },
  { key: "ai-model", label: "AI model" },
  { key: "developer-access", label: "Developer access" },
  { key: "activity", label: "Activity record" },
] as const;
type TabKey = (typeof TABS)[number]["key"];
// ?tab= picks the tab; an old link's #hash does too (#public-files lives under Workspace).
function tabFrom(search: string, hash: string): TabKey {
  const want = new URLSearchParams(search).get("tab") ?? (() => {
    try {
      return decodeURIComponent(hash.replace(/^#/, ""));
    } catch {
      return "";
    }
  })();
  return TABS.some((t) => t.key === want) ? (want as TabKey) : "workspace";
}

export default function Settings() {
  const ws = useWorkspace();
  const [tab, setTab] = useState<TabKey>("workspace");
  const pick = (k: string) => {
    setTab(k as TabKey);
    history.replaceState(null, "", `?tab=${k}`);
  };
  const ask = useAsk();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function clearWorkspace() {
    if (!window.confirm("Delete this browser's W3GENT workspace and its activity? This can't be undone.")) return;
    setBusy(true);
    setError("");
    try {
      // This browser's notification subscription belongs to the workspace being cleared.
      await unsubscribe({ win: window }).catch(() => null);
      const r = await fetch("/api/workspace/forget", { method: "POST", cache: "no-store" });
      if (!r.ok) throw new Error("forget failed");
      try {
        localStorage.removeItem("w3g_last_site");
        // The Inbox's offline copy and each site's "last visit" belong to the workspace too.
        localStorage.removeItem("w3g_inbox_cache");
        for (const k of Object.keys(localStorage)) if (k.startsWith("w3g_seen:")) localStorage.removeItem(k);
      } catch {}
      location.assign("/app");
    } catch {
      setError("The workspace couldn't be cleared. Try again later.");
      setBusy(false);
    }
  }
  useEffect(() => {
    setTab(tabFrom(location.search, location.hash));
    // An old #anchor link followed from this page changes only the hash.
    const onHash = () => setTab(tabFrom("", location.hash));
    window.addEventListener("hashchange", onHash);
    // By id, not as a selector: a hash that isn't a valid selector must not throw (O1 minor).
    requestAnimationFrame(() => {
      try {
        if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ block: "start" });
      } catch {
        // A malformed hash (such as #%E0) just doesn't scroll.
      }
    });
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return (
    <div className="max-w-3xl">
      <PageHead title="Settings" meta="This browser's workspace. There's no account: everything here belongs to this browser." />
      <Tabs label="Settings" items={TABS.map((t) => ({ key: t.key, label: t.label }))} value={tab} onChange={pick}>
      <div className="space-y-4">
      {tab === "workspace" ? (
      <>
      <Section id="workspace" title="Workspace">
        {ws.status !== "ready" ? (
          ws.status === "loading" ? <Skeleton lines={2} /> : <p role="status" className="text-dim">{STATUS_MESSAGES[ws.status]}</p>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <dt className="text-xs text-faint">Workspace</dt>
              <dd className="break-all font-mono text-[13px]" data-testid="workspace-id">{ws.workspace!.id}</dd>
            </div>
            <div>
              <dt className="text-xs text-faint">Created</dt>
              <dd>{new Date(ws.workspace!.createdAt).toLocaleDateString()}</dd>
            </div>
            <div>
              <dt className="text-xs text-faint">Sites</dt>
              <dd data-testid="count-sites">{ws.counts!.sites ?? 0}</dd>
            </div>
            <div>
              <dt className="text-xs text-faint">Live tests · connections</dt>
              <dd>
                <span data-testid="count-tests">{ws.counts!.tests ?? 0}</span> · <span data-testid="count-connections">{ws.counts!.connections ?? 0}</span>
              </dd>
            </div>
          </dl>
        )}
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
          <p className="flex-1 basis-64 text-xs text-faint">Clearing deletes the workspace and its activity on W3GENT&apos;s server and removes the cookie.</p>
          <button type="button" onClick={clearWorkspace} disabled={busy} className="ws-ghost border-ember/40 text-ember">
            Clear this browser&apos;s workspace
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-warn">
            {error}
          </p>
        ) : null}
      </Section>
      <PublicFiles />
      </>
      ) : null}

      {tab === "ai-model" ? (
      <Section id="ai-model" title="AI model">
        <p className="text-dim">A free, limited demo AI works without a key. To use your own provider and key, open the AI model tab in Ask agent. Your key stays in this browser and is sent only to the provider you choose.</p>
        <button type="button" className="ws-ghost" onClick={() => ask.open()}>
          Open Ask agent
        </button>
      </Section>
      ) : null}

      {tab === "notifications" ? (
        <>
          <Notifications />
          <InstallOffer className="ml-1" />
        </>
      ) : null}

      {tab === "developer-access" ? <DeveloperAccess /> : null}

      {tab === "activity" ? (
        <Section id="activity" title="Activity record">
          <ActivityLog />
        </Section>
      ) : null}
      </div>
      </Tabs>
    </div>
  );
}

function PublicFiles() {
  return (

      <Section id="public-files" title="W3GENT's public agent files">
        <p className="text-dim">W3GENT is itself an agentic site. These are the files other sites&apos; agents read.</p>
        <ul className="space-y-1 font-mono text-[13px]">
          {PUBLIC_FILES.map((f) => (
            <li key={f.href}>
              {/* Static files, not pages. */}
              <a className="text-ember hover:text-[#ffb08f]" href={f.href}>
                {f.label}
              </a>
            </li>
          ))}
        </ul>
      </Section>
  );
}
