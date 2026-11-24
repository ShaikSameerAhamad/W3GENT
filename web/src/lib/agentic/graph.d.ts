import type { Snapshot, Edge } from "./snapshot.js";
export type GraphNode = { id: string; label: string; kind: "front" | "agent" | "peer" | "mcp" | "action"; x: number; y: number };
export function layoutGraph(snapshot: Snapshot): { width: number; height: number; nodes: GraphNode[]; edges: Edge[] };
export const GRAPH_NODE: { width: number; height: number };
