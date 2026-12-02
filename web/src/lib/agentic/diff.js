// What changed between two snapshots of the same site, in the terms a person reviews:
// agents, partners, actions, MCP servers, allowed peers, policy, private fields, coded tools and
// model policy. Where files came from, the agent card, descriptions and model hints are ignored:
// they don't change what the site's agents can do.
const KINDS = ["front_man", "agent", "peer", "action", "mcp", "allowed_peer", "peer_policy", "private_field", "coded_tools", "model_policy"];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const list = (v) => (Array.isArray(v) ? v : []);

function sets(kind, before, after, items) {
  const a = new Set(list(before));
  const b = new Set(list(after));
  for (const name of b) if (!a.has(name)) items.push({ kind, change: "added", name });
  for (const name of a) if (!b.has(name)) items.push({ kind, change: "removed", name });
}

const isEmpty = (side) => side === undefined || (Array.isArray(side) && side.length === 0);

export function diffSnapshots(before, after) {
  const items = [];
  if ((before?.frontMan ?? null) !== (after?.frontMan ?? null)) items.push({ kind: "front_man", change: "changed", name: String(after?.frontMan ?? "") });

  const agentsA = new Map(list(before?.agents).map((x) => [x.name, x]));
  const agentsB = new Map(list(after?.agents).map((x) => [x.name, x]));
  for (const [name, b] of agentsB) {
    const a = agentsA.get(name);
    if (!a) items.push({ kind: "agent", change: "added", name });
    else if (a.description !== b.description || !same(a.tools, b.tools)) items.push({ kind: "agent", change: "changed", name });
  }
  for (const name of agentsA.keys()) if (!agentsB.has(name)) items.push({ kind: "agent", change: "removed", name });

  sets("peer", before?.peers, after?.peers, items);
  sets("action", before?.actions, after?.actions, items);
  sets("mcp", before?.mcps, after?.mcps, items);
  sets("allowed_peer", before?.allowedPeers, after?.allowedPeers, items);
  if ((before?.peerPolicy ?? "closed") !== (after?.peerPolicy ?? "closed")) items.push({ kind: "peer_policy", change: "changed", name: String(after?.peerPolicy ?? "closed") });

  // A field the earlier snapshot never recorded (saved before W3GENT read it) is not a change.
  const recorded = (key) => before && key in before;
  const fieldsOf = (snap) => new Map(list(snap?.privateFields).map((p) => [p.agent, p]));
  const pa = fieldsOf(before);
  const pb = fieldsOf(after);
  for (const agent of recorded("privateFields") ? new Set([...pa.keys(), ...pb.keys()]) : []) {
    for (const side of ["downstream", "upstream"]) {
      const a = pa.get(agent)?.[side];
      const b = pb.get(agent)?.[side];
      if (same(a ?? [], b ?? [])) continue;
      const change = isEmpty(a) ? "added" : isEmpty(b) ? "removed" : "changed";
      items.push({ kind: "private_field", change, name: `${agent}: ${side}` });
    }
  }

  if (recorded("codedTools") && Boolean(before?.codedTools) !== Boolean(after?.codedTools)) items.push({ kind: "coded_tools", change: "changed", name: String(Boolean(after?.codedTools)) });
  if (recorded("modelPolicy") && !same(before?.modelPolicy ?? null, after?.modelPolicy ?? null)) items.push({ kind: "model_policy", change: "changed", name: "model_policy" });

  const order = (i) => KINDS.indexOf(i.kind);
  items.sort((x, y) => order(x) - order(y) || x.name.localeCompare(y.name));
  return { items };
}

// What re-importing a site needs: nothing new, a silent save, or the user's review. Either file
// changing counts (actions, peer policy and allowed peers live in the manifest).
export function changeDecision(before, found) {
  if (!before) return { kind: "new" };
  if (before.manifestHash === found.manifestHash && before.networkHash === found.networkHash) return { kind: "same" };
  const { items } = diffSnapshots(before.snapshot, found.snapshot);
  return items.length ? { kind: "review", items } : { kind: "cosmetic" };
}

const NOUN = {
  front_man: "front agent",
  agent: "agent",
  peer: "partner",
  action: "action",
  mcp: "MCP server",
  allowed_peer: "allowed peer",
  peer_policy: "peer policy",
  private_field: "private-field rule",
  coded_tools: "coded tools",
  model_policy: "model policy",
};

// One plain line per change, e.g. "Added partner https://…".
export function changeLine(item) {
  if (item.kind === "coded_tools") return item.name === "true" ? "Now publishes coded tools" : "No longer publishes coded tools";
  if (item.kind === "peer_policy") return `Changed peer policy to ${item.name}`;
  if (item.kind === "front_man") return `Changed front agent to ${item.name}`;
  if (item.kind === "model_policy") return "Changed model policy";
  const verb = item.change === "added" ? "Added" : item.change === "removed" ? "Removed" : "Changed";
  return `${verb} ${NOUN[item.kind]} ${item.name}`;
}
