// A site's declared shape, built only from its own published files: agents, the links between
// them, partner networks, MCP tools and the website actions its manifest offers agents.
// Nothing here is inferred or tested; the UI labels every element "declared".
const isPeer = (ref) => typeof ref === "string" && /^https?:\/\//i.test(ref);
const isMcp = (ref) => ref !== null && typeof ref === "object" && typeof ref.url === "string";

export function buildSnapshot(manifest, network, networkName = manifest?.networks?.[0]?.name) {
  const entry = (manifest?.networks || []).find((n) => n.name === networkName) || {};
  const tools = Array.isArray(network?.tools) ? network.tools.filter((t) => t && typeof t.name === "string") : [];
  const agentNames = new Set(tools.map((t) => t.name));
  const edges = [];
  const peers = [];
  const mcps = [];
  const agents = tools.map((t) => {
    const refs = Array.isArray(t.tools) ? t.tools : [];
    for (const ref of refs) {
      if (isPeer(ref)) {
        edges.push({ from: t.name, to: ref, kind: "peer" });
        if (!peers.includes(ref)) peers.push(ref);
      } else if (isMcp(ref)) {
        edges.push({ from: t.name, to: ref.url, kind: "mcp" });
        if (!mcps.includes(ref.url)) mcps.push(ref.url);
      } else if (typeof ref === "string" && agentNames.has(ref)) {
        edges.push({ from: t.name, to: ref, kind: "agent" });
      }
    }
    return { name: t.name, description: String(t.function?.description || ""), tools: refs.map((r) => (isMcp(r) ? r.url : String(r))) };
  });
  const frontMan = entry.front_man || null;
  const actions = Array.isArray(manifest?.actions?.agentTools) ? manifest.actions.agentTools.map(String) : [];
  if (frontMan) for (const a of actions) edges.push({ from: frontMan, to: "website_" + a, kind: "action" });
  return {
    name: networkName || null,
    frontMan,
    description: String(network?.metadata?.description || entry.description || ""),
    peerPolicy: manifest?.peer_policy?.mode || "closed",
    allowedPeers: Array.isArray(manifest?.allowed_peers) ? manifest.allowed_peers.map(String) : [],
    bridge: Boolean(manifest?.actions?.bridge),
    actions,
    agents,
    edges,
    peers,
    mcps,
  };
}
