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

  const fieldsOf = (snap) => new Map(list(snap?.privateFields).map((p) => [p.agent, p]));
  const pa = fieldsOf(before);
  const pb = fieldsOf(after);
  for (const agent of new Set([...pa.keys(), ...pb.keys()])) {
    for (const side of ["downstream", "upstream"]) {
      const a = pa.get(agent)?.[side];
      const b = pb.get(agent)?.[side];
      if (same(a ?? [], b ?? [])) continue;
      const change = isEmpty(a) ? "added" : isEmpty(b) ? "removed" : "changed";
      items.push({ kind: "private_field", change, name: `${agent}: ${side}` });
    }
  }

  if (Boolean(before?.codedTools) !== Boolean(after?.codedTools)) items.push({ kind: "coded_tools", change: "changed", name: String(Boolean(after?.codedTools)) });
  if (!same(before?.modelPolicy ?? null, after?.modelPolicy ?? null)) items.push({ kind: "model_policy", change: "changed", name: "model_policy" });

  const order = (i) => KINDS.indexOf(i.kind);
  items.sort((x, y) => order(x) - order(y) || x.name.localeCompare(y.name));
  return { items };
}
