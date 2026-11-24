import type { Snapshot } from "./snapshot.js";
import type { Step } from "./live-test.js";
export type CheckId = "publish" | "run" | "grounded" | "second_origin" | "key_isolation" | "private_context" | "failures";
export type CheckStatus = "passed" | "failed" | "declared" | "caller" | "not_observable" | "not_run";
export type Check = { id: CheckId; status: CheckStatus; title: string; evidence: string };
export const CHECK_IDS: CheckId[];
export function conformanceReport(input: { origin: string; snapshot: Partial<Snapshot>; test: { outcome: string; reason: string | null; steps: Step[] } | null; viewer?: "self" | "shared" }): { checks: Check[] };
