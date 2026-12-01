// A site's declared shape, built only from its own published files: agents, the links between
// them, partner networks, MCP tools and the website actions its manifest offers agents.
// Nothing here is inferred or tested; the UI labels every element "declared".
const isPeer = (ref) => typeof ref === "string" && /^https?:\/\//i.test(ref);
const isMcp = (ref) => ref !== null && typeof ref === "object" && typeof ref.url === "string";

// Strings only, at most max of them, each at most len characters; anything else is dropped.
function strings(list, max = 20, len = 100) {
  return Array.isArray(list) ? list.filter((v) => typeof v === "string").slice(0, max).map((v) => v.slice(0, len)) : [];
}
// The runtime forwards everything when the allow list includes "*" (filterSlyData), in any form.
const allowSide = (v) => ((typeof v === "string" && v.includes("*")) || (Array.isArray(v) && v.includes("*")) ? "*" : strings(v, 50, 100));

// Which private-context fields each agent lets cross (its allow block), from the network itself.
function privateFieldsOf(tools) {
  return tools
    .filter((t) => t.allow && typeof t.allow === "object")
    .map((t) => ({ agent: t.name, downstream: allowSide(t.allow.to_downstream?.sly_data), upstream: allowSide(t.allow.to_upstream?.sly_data) }));
}

// W3GENT's proposed model_policy extension: per network entry, else the manifest's top level.
function modelPolicyOf(entry, manifest) {
  const p = entry.model_policy ?? manifest?.model_policy;
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  return { testedModels: strings(p.tested_models), requiredCapabilities: strings(p.required_capabilities) };
}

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
  const modelHints = [];
  for (const m of [network?.llm_config?.model_name, ...tools.map((t) => t.llm_config?.model_name)]) {
    if (typeof m === "string" && m && !modelHints.includes(m.slice(0, 100))) modelHints.push(m.slice(0, 100));
  }
  return {
    name: networkName || null,
    brand: typeof manifest?.brand === "string" && manifest.brand.trim() ? manifest.brand.trim().slice(0, 80) : null,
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
    privateFields: privateFieldsOf(tools),
    codedTools: Boolean(manifest?.coded_tools),
    modelHints,
    modelPolicy: modelPolicyOf(entry, manifest),
  };
}
