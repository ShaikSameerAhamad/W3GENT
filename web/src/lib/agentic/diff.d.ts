import type { Snapshot } from "./snapshot.js";
export type ChangeItem = {
  kind: "front_man" | "agent" | "peer" | "action" | "mcp" | "allowed_peer" | "peer_policy" | "private_field" | "coded_tools" | "model_policy";
  change: "added" | "removed" | "changed";
  name: string;
};
export function diffSnapshots(before: Partial<Snapshot>, after: Partial<Snapshot>): { items: ChangeItem[] };
type Rec = { manifestHash: string; networkHash: string; snapshot: Partial<Snapshot> };
export function changeDecision(before: Rec | undefined, found: Rec): { kind: "new" | "same" | "cosmetic" } | { kind: "review"; items: ChangeItem[] };
export function changeLine(item: ChangeItem): string;
