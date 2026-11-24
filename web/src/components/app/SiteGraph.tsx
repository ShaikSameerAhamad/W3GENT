"use client";
import { layoutGraph, GRAPH_NODE } from "@/lib/agentic/graph.js";

import type { Snapshot } from "@/lib/agentic/snapshot.js";

const FILL: Record<string, string> = { front: "#e94a23", agent: "#151920", peer: "#0a0d11", mcp: "#0a0d11", action: "#0a0d11" };
const short = (s: string) => (s.length > 22 ? s.slice(0, 21) + "…" : s);

// Read-only picture of what a site's own files declare. Names render as SVG text, never HTML.
export default function SiteGraph({ snapshot }: { snapshot: Snapshot }) {
  const g = layoutGraph(snapshot);
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const pad = 12;
  return (
    <figure className="space-y-3">
      <div className="overflow-x-auto rounded-lg border border-divider bg-charcoal p-2">
        <svg role="img" aria-label={`Declared graph of ${snapshot.name}`} width={g.width + pad * 2} height={g.height + pad * 2} viewBox={`${-pad} ${-pad} ${g.width + pad * 2} ${g.height + pad * 2}`}>
          {g.edges.map((e, i) => {
            const a = byId.get(e.from);
            const b = byId.get(e.to);
            if (!a || !b) return null;
            return <line key={i} x1={a.x + GRAPH_NODE.width / 2} y1={a.y + GRAPH_NODE.height} x2={b.x + GRAPH_NODE.width / 2} y2={b.y} stroke={e.kind === "peer" ? "#e94a23" : "#30343c"} strokeDasharray={e.kind === "action" ? "4 3" : undefined} strokeWidth={1.5} />;
          })}
          {g.nodes.map((n) => (
            <g key={n.id} transform={`translate(${n.x} ${n.y})`}>
              <rect width={GRAPH_NODE.width} height={GRAPH_NODE.height} rx={8} fill={FILL[n.kind] || "#151920"} stroke="#30343c" />
              <text x={10} y={18} fontSize={11} fill={n.kind === "front" ? "#0a0d11" : "#fff5e4"} fontFamily="var(--font-plex-mono), monospace">
                {short(n.label)}
              </text>
              <text x={10} y={34} fontSize={10} fill={n.kind === "front" ? "#0a0d11" : "#9fa3ab"}>
                {n.kind === "front" ? "front agent" : n.kind === "action" ? "website action" : n.kind}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <figcaption className="text-xs text-muted">Every agent and link here is declared in the site&apos;s own files. None of it is inferred.</figcaption>
      <table className="w-full text-left text-xs">
        <caption className="sr-only">Declared links</caption>
        <thead className="text-muted">
          <tr>
            <th className="py-1 pr-3 font-normal">From</th>
            <th className="py-1 pr-3 font-normal">To</th>
            <th className="py-1 font-normal">Kind</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {g.edges.map((e, i) => (
            <tr key={i} className="border-t border-divider">
              <td className="break-all py-1 pr-3">{e.from}</td>
              <td className="break-all py-1 pr-3">{e.to}</td>
              <td className="py-1">{e.kind}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
