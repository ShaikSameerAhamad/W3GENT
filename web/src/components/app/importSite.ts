// One import: parse what was pasted → ask consent for its origin → inspect in this browser →
// store what was observed. A denial or a parse failure sends nothing anywhere.
import { parseSiteInput } from "@/lib/agentic/url.js";
import { inspectSite, loadRuntimeModules } from "@/lib/agentic/inspect.js";
import { changeDecision, type ChangeItem } from "@/lib/agentic/diff.js";

export type ImportResult =
  | { ok: true; site: { id: string; networkName: string; origin: string }; cosmetic?: boolean }
  | { ok: false; reason: string; detail?: string; networks?: string[]; base?: string };

type Ask = (origin: string, purpose: string, extra?: { redirectFrom?: string }) => Promise<boolean>;

type Review = (items: ChangeItem[]) => Promise<boolean>;
type Known = { networkUrl: string; manifestHash: string; networkHash: string; snapshot: Parameters<typeof changeDecision>[1]["snapshot"] };

// A site already in this workspace whose network changed is shown to the user (what changed) before
// it is saved again. A change nothing W3GENT reads notices (whitespace, key order) saves silently.
export async function importSite(input: string, { ask, source, networkName, review }: { ask: Ask; source: "url" | "directory" | "nanda"; networkName?: string; review?: Review }): Promise<ImportResult> {
  const parsed = parseSiteInput(input);
  if (!parsed.ok) return { ok: false, reason: parsed.reason, detail: parsed.detail };
  if (!(await ask(parsed.origin, "read its agent manifest and network"))) return { ok: false, reason: "consent_denied" };
  const runtime = await loadRuntimeModules();
  const found = await inspectSite({ base: parsed.base, networkName: networkName ?? parsed.networkName }, { runtime, ask });
  if (!found.ok) return { ...found, base: parsed.base };
  let cosmetic = false;
  const known = await fetch("/api/sites?networkUrl=" + encodeURIComponent(found.networkUrl)).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  const before: Known | undefined = known?.sites?.find((x: Known) => x.networkUrl === found.networkUrl);
  const decision = changeDecision(before, found);
  if (decision.kind === "cosmetic") cosmetic = true;
  if (decision.kind === "review" && review && !(await review(decision.items))) return { ok: false, reason: "changes_declined" };
  const r = await fetch("/api/sites", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ networkUrl: found.networkUrl, source, manifestHash: found.manifestHash, networkHash: found.networkHash, snapshot: found.snapshot }),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data?.ok) return { ok: false, reason: data?.reason || "backend_unavailable" };
  return { ok: true, site: data.site, ...(cosmetic ? { cosmetic: true } : {}) };
}

export { reasonSentence } from "@/lib/agentic/reasons.js";
