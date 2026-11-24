// "List your site": what a site still needs to be a working agentic site and to be listed in
// W3GENT's open index. Built from what this browser read (inspectSite), the workspace's ownership
// proof, the latest live test and the listing. Each item has a one-sentence fix.
export const AGENTIFY_URL = "https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website";
export const READINESS_IDS = ["https", "manifest", "cors", "network_valid", "two_agents", "grounded", "peer_policy", "owner_verified", "live_test", "listed"];

export const REQUIRED = ["https", "manifest", "cors", "network_valid", "two_agents", "owner_verified"];

const TITLES = {
  https: "Served over HTTPS",
  manifest: "Publishes agent-manifest.json",
  cors: "Lets other sites read its agent files (CORS)",
  network_valid: "Its network file is valid",
  two_agents: "Has a front agent and at least one more agent",
  grounded: "Gives agents a grounded capability: a site action or MCP server (recommended)",
  peer_policy: "Allows the partner sites it calls (recommended)",
  owner_verified: "Its owner proved control",
  live_test: "Passed a live test (recommended)",
  listed: "Listed in the open index",
};

const FIXES = {
  https: "Serve the site over HTTPS; plain HTTP works only for local testing.",
  manifest: `Publish agent-manifest.json at the site's base address; Cognizant's agentify-website guide shows how: ${AGENTIFY_URL}`,
  cors: "Send the header Access-Control-Allow-Origin: * on agent-manifest.json and the network file so other sites' browsers can read them.",
  network_valid: `Publish the resolved network file the manifest names, and fix what the error describes (see ${AGENTIFY_URL}).`,
  two_agents: "Add at least one agent besides the front agent, so the network can delegate work.",
  grounded: "Give an agent a site action or an MCP server so its answers come from real data.",
  peer_policy: "Add the origin of every partner network your agents call to allowed_peers in agent-manifest.json.",
  owner_verified: "Open \"Prove you run this site\", publish the code at your site's /.well-known/w3gent-verify.txt and check it.",
  live_test: "Run a live test on the site page to show its agents answer in a browser.",
  listed: "Click \"List publicly\" once every required item is done.",
};

const originOf = (url) => {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
};

export function readiness({ parsed, inspect, verification, latestTest, listing }) {
  const st = {};
  const set = (id, value) => (st[id] = value);
  for (const id of READINESS_IDS) set(id, "todo");

  if (!parsed?.ok) set("https", "failed");
  else set("https", "done");

  const r = inspect?.reason;
  if (inspect?.ok) {
    set("manifest", "done");
    set("cors", "done");
    set("network_valid", "done");
  } else if (r === "blocked_by_cors") {
    set("cors", "failed");
  } else if (r === "manifest_not_found" || r === "manifest_invalid") {
    set("manifest", "failed");
    if (r === "manifest_invalid") set("cors", "done");
  } else if (r === "network_not_found" || r === "network_invalid" || r === "network_choice") {
    set("manifest", "done");
    set("cors", "done");
    set("network_valid", "failed");
  }

  if (inspect?.ok) {
    const s = inspect.snapshot || {};
    const agents = Array.isArray(s.agents) ? s.agents : [];
    const edges = Array.isArray(s.edges) ? s.edges : [];
    set("two_agents", agents.length >= 2 ? "done" : "failed");
    set("grounded", edges.some((e) => e.kind === "action" || e.kind === "mcp") ? "done" : "failed");
    const allowed = new Set((s.allowedPeers || []).map(originOf));
    const closed = (s.peerPolicy || "closed") === "closed";
    const missing = (s.peers || []).filter((p) => closed && !allowed.has(originOf(p)));
    set("peer_policy", missing.length ? "failed" : "done");
  }

  if (verification?.status === "verified") set("owner_verified", "done");
  if (latestTest) set("live_test", latestTest.outcome === "passed" ? "done" : "failed");
  if (listing) set("listed", listing.status === "listed" ? "done" : "failed");

  const items = READINESS_IDS.map((id) => ({ id, status: st[id], title: TITLES[id], fix: FIXES[id] }));
  // Exactly what W3GENT's server requires to list: its files check and a verified owner. The rest is advice.
  const canList = REQUIRED.every((id) => st[id] === "done");
  return { items, canList };
}
