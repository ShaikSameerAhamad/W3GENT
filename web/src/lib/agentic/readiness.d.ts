import type { Snapshot } from "./snapshot.js";
export type ReadinessItem = { id: string; status: "done" | "todo" | "failed"; title: string; fix: string };
export const AGENTIFY_URL: string;
export const READINESS_IDS: string[];
export function readiness(input: {
  parsed: { ok: boolean; reason?: string } | null;
  inspect: { ok: true; snapshot: Partial<Snapshot> } | { ok: false; reason: string; detail?: string } | null;
  verification: { status: string } | null;
  latestTest: { outcome: string } | null;
  listing: { status: string } | null;
}): { items: ReadinessItem[]; canList: boolean };
export const REQUIRED: string[];
