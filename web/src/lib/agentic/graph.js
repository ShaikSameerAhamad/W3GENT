// Deterministic layered layout of a site's declared graph: the front agent on top, agents it
// calls below, deeper or unreachable agents next, then partner networks, MCP tools and website
// actions in the last row. Nodes are exactly the snapshot's elements; edges are copied as declared.
const NODE_W = 160;
const GAP = 40;
const ROW_H = 110;
const NODE_H = 44;

export function layoutGraph(snapshot) {
  const agents = snapshot.agents.map((a) => a.name);
  const agentEdges = snapshot.edges.filter((e) => e.kind === "agent");
  const depth = new Map();
  if (snapshot.frontMan && agents.includes(snapshot.frontMan)) {
    depth.set(snapshot.frontMan, 0);
    const queue = [snapshot.frontMan];
    while (queue.length) {
      const from = queue.shift();
      for (const e of agentEdges) {
        if (e.from === from && !depth.has(e.to)) {
          depth.set(e.to, depth.get(from) + 1);
          queue.push(e.to);
        }
      }
    }
  }
  const rows = [[], [], []];
  for (const name of agents) {
    const d = depth.has(name) ? Math.min(depth.get(name), 2) : 2;
    rows[d].push({ id: name, label: name, kind: d === 0 ? "front" : "agent" });
  }
  const outer = [
    ...snapshot.peers.map((p) => ({ id: p, label: p.replace(/^https?:\/\//, ""), kind: "peer" })),
    ...snapshot.mcps.map((m) => ({ id: m, label: m.replace(/^https?:\/\//, ""), kind: "mcp" })),
    ...snapshot.actions.map((a) => ({ id: "website_" + a, label: a, kind: "action" })),
  ];
  const used = rows.filter((r) => r.length);
  if (outer.length) used.push(outer);
  const widest = Math.max(1, ...used.map((r) => r.length));
  const width = widest * (NODE_W + GAP) - GAP;
  const nodes = [];
  used.forEach((row, r) => {
    const rowWidth = row.length * (NODE_W + GAP) - GAP;
    const offset = Math.floor((width - rowWidth) / 2);
    row.forEach((n, i) => nodes.push({ ...n, x: offset + i * (NODE_W + GAP), y: r * ROW_H }));
  });
  return { width, height: Math.max(0, used.length - 1) * ROW_H + NODE_H, nodes, edges: snapshot.edges.map((e) => ({ ...e })) };
}

export const GRAPH_NODE = { width: NODE_W, height: NODE_H };
