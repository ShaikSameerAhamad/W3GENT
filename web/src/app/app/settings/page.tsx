"use client";
import { useState } from "react";

export default function Settings() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function clearWorkspace() {
    if (!window.confirm("Delete this browser's W3GENT workspace and its activity? This can't be undone.")) return;
    setBusy(true);
    setError("");
    try {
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
