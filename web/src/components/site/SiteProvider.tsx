"use client";
import { ensureWorkspace } from "@/lib/app/ensure.js";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useConsent } from "@/components/app/useConsent";
import { reasonSentence } from "@/components/app/importSite";
import type { Verification } from "@/components/app/TrustCard";
import type { Listing } from "@/components/app/ListingPanel";
import type { Connection, SiteRef } from "@/components/app/ConnectionPanel";
import type { Step } from "@/components/app/TestTrace";
import type { Capability } from "@/components/app/reuse";
import type { Snapshot } from "@/lib/agentic/snapshot.js";
import type { FilesCheck } from "@/lib/app/site-health.js";
import { runLiveTest, createBrowserEngine } from "@/lib/agentic/live-test.js";
import { preflightLiveTest } from "@/lib/agentic/preflight.js";
import { inspectSite, loadRuntimeModules } from "@/lib/agentic/inspect.js";
import { modelFit, activeModel } from "@/lib/agentic/model-fit.js";
import { useSites } from "@/components/shell/useSites";

export type Site = SiteRef & { status: string; source: string; manifestHash: string; networkHash: string; fetchedAt: string; snapshot: Snapshot; filesCheck: FilesCheck; verified: boolean };
export type TestRun = { id: string; outcome: "passed" | "failed"; reason: string | null; steps: Step[]; startedAt: string; endedAt: string; shared?: boolean };
export type Detail = { site: Site; tests: TestRun[]; connections: Connection[]; verification: Verification | null; listing: Listing; dashboard: { on: boolean; createdAt: string } | null };
export type Live = { running: boolean; steps: Step[]; saveError?: boolean; result?: { outcome: string; reason: string | null; reply: string | null; ran?: boolean } };
type ModelAsk = { tested: string[]; active: string; resolve: (ok: boolean) => void };

type SiteView = {
  id: string;
  detail: Detail | null | "missing" | "error";
  caps: Capability[] | null;
  packages: { origin: string; status: string; packageUrl: string }[];
  nanda: { listed: boolean; domainVerified: boolean } | null;
  fileCheck: { busy: boolean; error: string | null };
  live: Live;
  verifyBusy: boolean;
  verifyError: string | null;
  load: () => Promise<void>;
  loadCaps: () => Promise<void>;
  checkFiles: () => Promise<void>;
  runTest: () => Promise<void>;
  verify: (step: "verify" | "verify/check") => Promise<void>;
  remove: () => Promise<void>;
  ask: ReturnType<typeof useConsent>["ask"];
  workspaceSites: SiteRef[];
};

const Ctx = createContext<SiteView | null>(null);
export const useSite = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSite outside a site page");
  return v;
};
const DAY = 86400000;

// Everything one site's pages share: its record, tests, capabilities, the server's file check (run
// when missing or older than a day), the live test, ownership proof and removal.
export function SiteProvider({ id, children }: { id: string; children: React.ReactNode }) {
  const router = useRouter();
  const shell = useSites();
  const { ask, dialog } = useConsent();
  const [detail, setDetail] = useState<SiteView["detail"]>(null);
  const [caps, setCaps] = useState<Capability[] | null>(null);
  const [packages, setPackages] = useState<SiteView["packages"]>([]);
  const [nanda, setNanda] = useState<SiteView["nanda"]>(null);
  const [fileCheck, setFileCheck] = useState({ busy: false, error: null as string | null });
  const [live, setLive] = useState<Live>({ running: false, steps: [] });
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [modelAsk, setModelAsk] = useState<ModelAsk | null>(null);
  const autoChecked = useRef(false);

  const load = useCallback(async () => {
    try {
      const d = await fetch(`/api/sites/${id}`, { cache: "no-store" });
      if (d.status === 404) return setDetail("missing");
      if (!d.ok) return setDetail("error");
      setDetail(await d.json());
    } catch {
      setDetail("error");
    }
  }, [id]);
  const loadCaps = useCallback(async () => {
    const r = await fetch("/api/capabilities", { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    setCaps(Array.isArray(d?.capabilities) ? d.capabilities.filter((c: Capability) => c.siteId === id) : []);
  }, [id]);

  useEffect(() => {
    autoChecked.current = false;
    setDetail(null);
    setCaps(null);
    setLive({ running: false, steps: [] });
    void (async () => {
      await ensureWorkspace();
      await Promise.all([load(), loadCaps()]);
    })();
  }, [load, loadCaps]);
  useEffect(() => {
    void fetch("/api/packages", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPackages(Array.isArray(d?.checks) ? d.checks : []))
      .catch(() => null);
  }, []);
  const origin = detail && typeof detail === "object" ? detail.site.origin : null;
  useEffect(() => {
    if (!origin) return;
    fetch("/api/index", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const hit = (d?.entries ?? []).find((e: { url: string; nanda?: { listed: boolean } }) => {
          try {
            return e?.nanda?.listed && new URL(e.url).origin === origin;
          } catch {
            return false;
          }
        });
        setNanda(hit ? hit.nanda : null);
      })
      .catch(() => null);
  }, [origin]);

  const checkFiles = useCallback(async () => {
    setFileCheck({ busy: true, error: null });
    const r = await fetch(`/api/sites/${id}/file-check`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (!r?.ok) {
      const reason = data?.reason || "backend_unavailable";
      setFileCheck({ busy: false, error: reason === "site_unreachable" ? "Couldn't reach the site right now. Your last result stays." : reasonSentence(reason) });
      return;
    }
    setFileCheck({ busy: false, error: null });
    await Promise.all([load(), shell.reload()]);
  }, [id, load, shell]);

  // A site never checked, or checked more than a day ago, is checked once when its pages open.
  useEffect(() => {
    if (!detail || typeof detail !== "object" || autoChecked.current) return;
    const at = detail.site.filesCheck?.checkedAt;
    if (!at || Date.now() - Date.parse(at) > DAY) {
      autoChecked.current = true;
      void checkFiles();
    }
  }, [detail, checkFiles]);

  const runTest = useCallback(async () => {
    if (!detail || typeof detail !== "object") return;
    const site = detail.site;
    // A site that says which models it was tested with gets a warning first on any other model.
    const active = await activeModel();
    const fit = modelFit(site.snapshot.modelPolicy, active);
    if (fit.fit === "outside" && !(await new Promise<boolean>((resolve) => setModelAsk({ tested: fit.tested, active, resolve })))) {
      setLive({ running: false, steps: [], result: { outcome: "failed", reason: "model_declined", reply: null } });
      return;
    }
    if (!(await ask(site.origin, "run its agents in your browser for a live test"))) {
      setLive({ running: false, steps: [], result: { outcome: "failed", reason: "consent_denied", reply: null } });
      return;
    }
    setLive({ running: true, steps: [] });
    // The site must still serve the network that was imported before it runs (redirects and other origins ask first).
    const runtime = await loadRuntimeModules();
    const base = site.networkUrl.slice(0, site.networkUrl.lastIndexOf("/"));
    const pre = await preflightLiveTest({ base, networkName: site.networkName, networkHash: site.networkHash }, { inspect: (input) => inspectSite(input, { runtime, ask }) });
    if (!pre.ok) {
      setLive({ running: false, steps: [], result: { outcome: "failed", reason: pre.reason, reply: null } });
      return;
    }
    const result = await runLiveTest(site.networkUrl, { createEngine: createBrowserEngine, ask, onStep: (s: Step) => setLive((l) => ({ ...l, steps: [...l.steps, s] })) });
    setLive({ running: false, steps: result.steps, result: { ...result, ran: true } });
    const saved = await fetch(`/api/sites/${site.id}/tests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ outcome: result.outcome, reason: result.reason, steps: result.steps, startedAt: result.startedAt, endedAt: result.endedAt }),
    }).catch(() => null);
    if (!saved?.ok) setLive((l) => ({ ...l, saveError: true }));
    await load();
  }, [detail, ask, load]);

  // Ownership proof: get this workspace's code, then ask W3GENT's server to read the site's file.
  const verify = useCallback(
    async (step: "verify" | "verify/check") => {
      setVerifyBusy(true);
      setVerifyError(null);
      const r = await fetch(`/api/sites/${id}/${step}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
      const data = await r?.json().catch(() => null);
      if (!r?.ok) setVerifyError(reasonSentence(data?.reason || "backend_unavailable"));
      setVerifyBusy(false);
      await Promise.all([load(), shell.reload()]);
    },
    [id, load, shell],
  );

  const remove = useCallback(async () => {
    await fetch(`/api/sites/${id}`, { method: "DELETE" });
    await shell.reload();
    router.push("/app");
  }, [id, shell, router]);

  const workspaceSites = (shell.sites ?? []) as SiteRef[];
  return (
    <Ctx.Provider value={{ id, detail, caps, packages, nanda, fileCheck, live, verifyBusy, verifyError, load, loadCaps, checkFiles, runTest, verify, remove, ask, workspaceSites }}>
      {dialog}
      {modelAsk ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="model-title" className="ws-panel w-full max-w-md space-y-4 p-5 text-sm">
            <h2 id="model-title" className="text-base font-semibold">
              Different model
            </h2>
            <p className="text-dim">
              This site says it was tested with {modelAsk.tested.join(", ")}. You&apos;re using {modelAsk.active}. Results may differ.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => (modelAsk.resolve(false), setModelAsk(null))} className="ws-ghost">
                Cancel
              </button>
              <button type="button" onClick={() => (modelAsk.resolve(true), setModelAsk(null))} className="ws-btn">
                Run anyway
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {children}
    </Ctx.Provider>
  );
}
