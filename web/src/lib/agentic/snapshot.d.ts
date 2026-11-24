export type Edge = { from: string; to: string; kind: "agent" | "peer" | "mcp" | "action" };
export type Snapshot = {
  name: string | null;
  frontMan: string | null;
  description: string;
  peerPolicy: string;
  allowedPeers: string[];
  bridge: boolean;
  actions: string[];
  agents: { name: string; description: string; tools: string[] }[];
  edges: Edge[];
  peers: string[];
  mcps: string[];
};
export function buildSnapshot(manifest: unknown, network: unknown, networkName?: string): Snapshot;
