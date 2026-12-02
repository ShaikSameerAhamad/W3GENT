import type { Snapshot } from "./snapshot.js";
import type { Ask, RuntimeModules } from "./inspect.js";
export const DRIFT_PURPOSE: string;
export type Drift = { networkUrl: string; manifestHash: string; networkHash: string; declarationHash: string; snapshot: Partial<Snapshot> | null; savedAt: string };
export type DriftResult = { status: "none" } | { status: "same"; declarationHash: string | null } | { status: "changed"; lines: string[]; declarationHash: string | null } | { status: "unavailable" };
export function driftCheck(watch: { drift?: Drift | null }, deps: { ask: Ask; fetchImpl?: typeof fetch; runtime?: RuntimeModules; loadRuntime?: () => Promise<RuntimeModules> }): Promise<DriftResult>;
