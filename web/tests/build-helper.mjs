// Builds W3GENT's agent bundle into a temporary folder that holds only what the build reads.
import { mkdtempSync, cpSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const WEB = fileURLToPath(new URL("..", import.meta.url));
export const OFFLINE = fileURLToPath(new URL("../../provider-sites/.build/voltparts/.official", import.meta.url));
export const haveOffline = existsSync(join(OFFLINE, "skills", "agentify-website", "runtime"));

// Locally, a missing copy of the pinned runtime may skip the build tests. In CI they must run:
// buildAgent then clones the pin itself, so the conformance checks can never pass by skipping.
export function skipReason(have, env = process.env) {
  return have || env.CI ? false : "no local copy of the pinned runtime (set CI=1 to fetch it)";
}

export function offlineDirFor(have) {
  return have ? OFFLINE : undefined;
}

export function tempWeb() {
  const dir = mkdtempSync(join(tmpdir(), "w3gent-web-"));
  cpSync(join(WEB, "agent", "agent-manifest.template.json"), join(dir, "agent", "agent-manifest.template.json"));
  for (const f of ["w3gent.hocon", "links.json", "site-actions.js"]) {
    if (existsSync(join(WEB, "public", f))) cpSync(join(WEB, "public", f), join(dir, "public", f));
  }
  return dir;
}

export async function buildTemp(origin = "https://w3gent.vercel.app", { withLog = false } = {}) {
  const { buildAgent } = await import("../agent/build-agent.mjs");
  const dir = tempWeb();
  const { log } = buildAgent({ webRoot: dir, origin, offlineDir: offlineDirFor(haveOffline), quiet: true });
  return withLog ? { dir, log } : dir;
}
