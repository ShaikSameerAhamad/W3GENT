"use client";
import { useEffect, useState } from "react";
import { pushState, subscribe, unsubscribe } from "@/lib/agentic/push-client.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";

const STATE_WORDS: Record<string, string> = {
  on: "On in this browser: watch alerts arrive even when W3GENT is closed.",
  off: "Off in this browser. Alerts still show on the Watches page.",
  denied: "Blocked by this browser. Allow notifications for this site in the browser's settings, then turn them on here.",
  unsupported: "This browser can't show push notifications. Alerts still show on the Watches page.",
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
    <section data-testid="notifications" className="space-y-3 rounded-lg border border-divider bg-surface p-4 text-sm">
      <h2 className="font-semibold">Notifications</h2>
      <p data-testid="push-state">{state ? STATE_WORDS[state] : "Checking…"}</p>
      <div className="flex flex-wrap gap-2">
        {state === "off" ? (
          <button type="button" disabled={busy} onClick={turnOn} className="rounded-md bg-vermilion px-3 py-1.5 font-medium text-charcoal disabled:opacity-50">
            Turn on notifications
          </button>
        ) : null}
        {state === "on" ? (
          <>
            <button type="button" disabled={busy} onClick={() => void test()} className="rounded-md border border-divider px-3 py-1.5 hover:border-vermilion disabled:opacity-50">
              Send a test notification
            </button>
            <button type="button" disabled={busy} onClick={() => void turnOff()} className="rounded-md border border-divider px-3 py-1.5 hover:border-vermilion disabled:opacity-50">
              Turn off
            </button>
          </>
        ) : null}
      </div>
      {note ? <p role="status">{note}</p> : null}
      <p className="text-xs text-muted">Notifications say what changed and when; they never reserve anything. Email alerts aren&apos;t available yet.</p>
    </section>
  );
}

export default function Settings() {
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
      location.assign("/app");
    } catch {
      setError("The workspace couldn't be cleared. Try again later.");
      setBusy(false);
    }
  }
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <section className="space-y-2 rounded-lg border border-divider bg-surface p-4 text-sm">
        <h2 className="font-semibold">AI model</h2>
        <p className="text-muted">
          A free, limited demo AI works without a key. To use your own provider and key, open AI model settings in the agent panel.
          Your key stays in this browser and is sent only to the provider you choose.
        </p>
      </section>
      <Notifications />
      <section className="space-y-3 rounded-lg border border-divider bg-surface p-4 text-sm">
        <h2 className="font-semibold">This browser&apos;s workspace</h2>
        <p className="text-muted">Clearing deletes the workspace and its activity on W3GENT&apos;s server and removes the cookie.</p>
        <button
          type="button"
          onClick={clearWorkspace}
          disabled={busy}
          className="rounded-md border border-vermilion px-3 py-2 text-vermilion outline-none hover:bg-vermilion hover:text-charcoal focus-visible:ring-2 focus-visible:ring-vermilion disabled:opacity-50"
        >
          Clear this browser&apos;s workspace
        </button>
        {error ? (
          <p role="alert" className="text-vermilion">
            {error}
          </p>
        ) : null}
      </section>
    </div>
  );
}
