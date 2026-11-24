// A site's MVP §6 conformance report, from what W3GENT can honestly know: the site's own published
// files (snapshot) and what this browser saw in a live test (steps). A check that can't be seen
// from outside says so; nothing that wasn't observed is ever "passed".
import { reasonSentence } from "./reasons.js";

export const CHECK_IDS = ["publish", "run", "grounded", "second_origin", "key_isolation", "private_context", "failures"];

const TITLES = {
  publish: "Publishes a manifest and a two-agent network from an ordinary web host",
  run: "Runs in a browser on the caller's model router",
  grounded: "Calls an internal agent and a grounded capability (MCP or a site action)",
  second_origin: "Is loaded by exact network name from a second origin after approval",
  key_isolation: "Never receives the visitor's key and can't change the caller's router",
  private_context: "Passes no private context to partners unless a named field is allowed",
  failures: "Invalid networks, cycles, over-budget runs and denied origins stop with visible errors",
};

const hostOf = (origin) => {
  try {
    return new URL(origin).host;
  } catch {
    return "";
  }
};
const isLoopbackHttp = (origin) => /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);

export function conformanceReport({ origin, snapshot, test }) {
  const s = snapshot || {};
  const agents = Array.isArray(s.agents) ? s.agents : [];
  const edges = Array.isArray(s.edges) ? s.edges : [];
  const steps = Array.isArray(test?.steps) ? test.steps : [];
  const host = hostOf(origin);
  const agentNames = new Set(agents.map((a) => a.name));
  const ran = test?.outcome === "passed";
  // The runtime records W3GENT (the top page) as `origin`; a hop to anyone but this site is a partner.
  const partnerHops = steps.filter((x) => x.kind === "remote_call" && x.peerOrigin && x.peerOrigin !== host);
  const checks = [];
  const add = (id, status, evidence) => checks.push({ id, status, title: TITLES[id], evidence });

  if (agents.length < 2) add("publish", "failed", "It publishes a one-agent network; the check asks for two.");
  else if (isLoopbackHttp(origin)) add("publish", "not_observable", `It's served from a local address (${origin}), not an ordinary HTTPS host.`);
  else add("publish", "passed", `From its files: a manifest and a ${agents.length}-agent network served from ${origin}.`);

  const routerNote = " Note: its own default router isn't observable from outside.";
  if (!test) add("run", "not_run", "Run a live test to check this." + routerNote);
  else if (ran) add("run", "passed", "Seen in this browser: it ran as a peer on the caller's router (W3GENT's free AI or your own key)." + routerNote);
  else add("run", "failed", `Seen in this browser: ${reasonSentence(test.reason || "unknown")}` + routerNote);

  const hasAgentEdge = edges.some((e) => e.kind === "agent");
  const hasCapability = edges.some((e) => e.kind === "action" || e.kind === "mcp");
  const hasMcp = Array.isArray(s.mcps) && s.mcps.length > 0;
  const usedCapability = steps.some(
    (x) => x.kind === "tool" && x.phase === "end" && x.ok === true && typeof x.tool === "string" && (x.tool.startsWith("website_") || (hasMcp && !agentNames.has(x.tool) && !/^https?:/i.test(x.tool))),
  );
  if (!hasAgentEdge || !hasCapability) add("grounded", "failed", !hasAgentEdge ? "From its files: no agent calls another of its agents." : "From its files: it declares no MCP server or site action.");
  else if (usedCapability) add("grounded", "passed", "Seen in this browser: an agent called a grounded capability during the test.");
  else add("grounded", "declared", "From its files: an internal agent and a grounded capability are declared; the test didn't use them.");

  if (!test) add("second_origin", "not_run", "Run a live test to check this.");
  else if (ran) {
    const loaded = [...new Set(partnerHops.filter((x) => x.phase === "end" && x.ok === true).map((x) => x.peerOrigin))];
    add("second_origin", "passed", "Seen in this browser: W3GENT, on another origin, loaded its exact network after your approval" + loaded.map((h) => ` and it loaded ${h}`).join("") + ".");
  } else add("second_origin", "failed", `Seen in this browser: ${reasonSentence(test.reason || "unknown")}`);

  add("key_isolation", "caller", "Keeping your key is the caller's job: W3GENT's runtime sent it only to your router. A site can't change that.");

  const privateFields = Array.isArray(s.privateFields) ? s.privateFields : [];
  if (privateFields.some((p) => p.downstream === "*")) add("private_context", "failed", "From its files: it forwards every private field to the agents it calls (allow rule \"*\").");
  else if (test?.reason === "private_context_leak") add("private_context", "failed", "Seen in this browser: a private field W3GENT gave it reached a partner.");
  else if (ran && partnerHops.length) add("private_context", "passed", "Seen in this browser: it called a partner, and the private field W3GENT gave it didn't go along.");
  else if (ran) add("private_context", "not_run", "Seen in this browser: no partner was called in this test, so there was nothing to check.");
  else add("private_context", "not_run", "Run a live test to check this.");

  const stopped = test && ["cycle", "over_budget", "policy_refused"].includes(test.reason) ? ` This test was stopped with a visible error: ${test.reason}.` : "";
  add("failures", "not_observable", "Stopping invalid networks, cycles, over-budget runs and denied origins is the caller's runtime's job. W3GENT's own runtime is tested for all four." + stopped);

  return { checks };
}
