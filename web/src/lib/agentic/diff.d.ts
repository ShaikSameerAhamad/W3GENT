import type { Snapshot } from "./snapshot.js";
export type ChangeItem = {
  kind: "front_man" | "agent" | "peer" | "action" | "mcp" | "allowed_peer" | "peer_policy" | "private_field" | "coded_tools" | "model_policy";
  change: "added" | "removed" | "changed";
  name: string;
};
export function diffSnapshots(before: Partial<Snapshot>, after: Partial<Snapshot>): { items: ChangeItem[] };
