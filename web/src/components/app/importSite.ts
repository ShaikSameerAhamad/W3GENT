// One import: parse what was pasted → ask consent for its origin → inspect in this browser →
// store what was observed. A denial or a parse failure sends nothing anywhere.
import { parseSiteInput } from "@/lib/agentic/url.js";
import { inspectSite, loadRuntimeModules } from "@/lib/agentic/inspect.js";
import { diffSnapshots, type ChangeItem } from "@/lib/agentic/diff.js";

export type ImportResult =
  | { ok: true; site: { id: string; networkName: string; origin: string }; cosmetic?: boolean }
  | { ok: false; reason: string; detail?: string; networks?: string[]; base?: string };

type Ask = (origin: string, purpose: string, extra?: { redirectFrom?: string }) => Promise<boolean>;

type Review = (items: ChangeItem[]) => Promise<boolean>;
type Known = { networkUrl: string; networkHash: string; snapshot: Parameters<typeof diffSnapshots>[0] };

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
  const known = await fetch("/api/sites").then((x) => (x.ok ? x.json() : null)).catch(() => null);
  const before: Known | undefined = known?.sites?.find((x: Known) => x.networkUrl === found.networkUrl);
  if (before && before.networkHash !== found.networkHash) {
    const { items } = diffSnapshots(before.snapshot, found.snapshot);
    if (!items.length) cosmetic = true;
    else if (review && !(await review(items))) return { ok: false, reason: "changes_declined" };
  }
  const r = await fetch("/api/sites", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ networkUrl: found.networkUrl, source, manifestHash: found.manifestHash, networkHash: found.networkHash, snapshot: found.snapshot }),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data?.ok) return { ok: false, reason: data?.reason || "backend_unavailable" };
  return { ok: true, site: data.site, ...(cosmetic ? { cosmetic: true } : {}) };
}

// One human sentence per failure reason; the reason code is shown next to it.
export function reasonSentence(reason: string, detail?: string, networkName?: string): string {
  switch (reason) {
    case "https_required":
      return "Only HTTPS addresses can be imported (plain HTTP works only for this computer's own addresses).";
    case "invalid_url":
      return detail || "That isn't a site address. Paste the site address or its network URL.";
    case "consent_denied":
      return detail ? `Stopped: ${detail}. Nothing was sent there.` : "Nothing was sent.";
    case "blocked_by_cors":
      return "The browser couldn't read this site's files. Most often the site doesn't allow other sites to read them (no CORS header).";
    case "manifest_not_found":
      return "No agent-manifest.json at this address.";
    case "manifest_invalid":
      return "The site's agent-manifest.json isn't valid" + (detail ? `: ${detail}` : ".");
    case "network_not_found":
      return `This site has no network named ${networkName ?? ""}.`.replace(" .", ".");
    case "network_invalid":
      return "The network file isn't valid" + (detail ? `: ${detail}` : ".");
    case "network_choice":
      return "This site publishes several networks. Choose one.";
    case "timeout":
      return "The site took too long to answer.";
    case "policy_refused":
      return "Stopped: " + (detail || "it tried to reach a site that isn't allowed.");
    case "changes_declined":
      return "Nothing was changed. W3GENT keeps the version you reviewed before.";
    case "private_context_leak":
      return "Stopped: this site passed private data it was given on to a partner without naming that field in an allow rule.";
    case "cycle":
      return "Stopped: its agents call each other in a loop (composition cycle).";
    case "over_budget":
      return "Stopped: the run used up its step limit without an answer.";
    case "model_error":
      return "The AI model didn't answer. Try again, or set your own key in AI model settings.";
    case "network_changed":
      return "The site's network changed since you imported it. Import it again to review the change, then test it.";
    case "rate_limited":
      return "This workspace reached today's limit for this. Try again tomorrow.";
    case "too_many_sites":
      return "This workspace holds the maximum number of sites. Remove one first.";
    case "snapshot_too_large":
      return "This site's description is too large for W3GENT to store.";
    case "backend_unavailable":
      return "W3GENT couldn't save this right now. Try again in a moment.";
    default:
      return "Something went wrong" + (detail ? `: ${detail}` : ".");
  }
}
