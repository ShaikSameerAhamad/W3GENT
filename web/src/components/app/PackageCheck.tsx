"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useConsent } from "@/components/app/useConsent";
import { apiJson } from "@/components/app/reuse";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import PackageCard, { type PackageCheck as Check } from "@/components/app/PackageCard";

const hostOf = (raw: string) => {
  try {
    return new URL(raw).host;
  } catch {
    return null;
  }
};

// "Agent packages (WebAgentica)": paste a site or package address; W3GENT's server reads it after
// the visitor allows it, verifies each package and keeps the result in this workspace.
export default function PackageCheck({ request }: { request?: { url: string; n: number } | null } = {}) {
  const { ask, dialog } = useConsent();
  const [address, setAddress] = useState("");
  const [checks, setChecks] = useState<Check[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await apiJson("/api/packages");
    if (r.ok) setChecks((r.data?.checks as Check[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const box = useRef<HTMLElement>(null);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    await check(address);
  };
  // A package link pasted in Discover's main box is checked here, after the same consent.
  useEffect(() => {
    if (!request) return;
    setAddress(request.url);
    box.current?.scrollIntoView({ block: "center" });
    void check(request.url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.n]);
  const check = async (raw: string) => {
    const address = raw.trim();
    const host = hostOf(address);
    if (!host) return setNote(reasonSentence("invalid_url"));
    const origin = new URL(address).origin;
    setNote(null);
    if (!(await ask(origin, `W3GENT's server reads ${host}'s home page and its agent package. Nothing is installed or run.`))) return setNote("Nothing was checked.");
    setBusy(true);
    const r = await apiJson("/api/packages/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: address.trim() }) });
    setBusy(false);
    if (!r.ok) return setNote(reasonSentence(String(r.data?.reason || "backend_unavailable")));
    await load();
  };

  return (
    <section ref={box} data-testid="package-check" className="u-pn u-pad space-y-3">
      {dialog}
      <h2 className="text-sm font-semibold">Agent packages (WebAgentica)</h2>
      <p className="text-xs text-faint">
        Some sites publish a signed agent package (<span className="font-mono">agent.pkg</span>) that you run in a WebAgentica browser with your own model. W3GENT finds it and checks who signed it and what it asks for. It never runs it.{" "}
        <a href="/app/docs#interop" className="underline">
          About WebAgentica
        </a>
      </p>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => void run(e)}>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Site or package address</span>
          <input aria-label="Site or package address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="https://site.example" className="u-in" />
        </label>
        <button type="submit" disabled={busy || !address.trim()} className="u-b">
          {busy ? "Checking…" : "Check for agent packages"}
        </button>
      </form>
      {note ? <p role="status" className="text-sm">{note}</p> : null}
      <div className="space-y-3">
        {checks.map((c) => (
          <PackageCard
            key={c.id}
            check={c}
            onDelete={() =>
              void apiJson(`/api/packages/${c.id}`, { method: "DELETE" }).then(() => load())
            }
          />
        ))}
      </div>
    </section>
  );
}
