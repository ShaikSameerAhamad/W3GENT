import type { Snapshot } from "./snapshot.js";
export type RuntimeModules = { parseHocon: (text: string) => unknown; AgentNetwork: new (config: unknown, name: string) => unknown; validateNetwork: (network: unknown) => { errors: string[] } };
export type InspectOk = { ok: true; base: string; networkName: string; networkUrl: string; networks: string[]; files: { manifest: string; network: string }; origins: string[]; manifestHash: string; networkHash: string; snapshot: Snapshot };
export type InspectFail = { ok: false; reason: string; detail?: string; networks?: string[] };
export type Ask = (origin: string, purpose: string, extra?: { redirectFrom?: string }) => Promise<boolean>;
export function nestingDepth(text: string): number;
export function sha256Hex(text: string): Promise<string>;
export function loadRuntimeModules(): Promise<RuntimeModules>;
export function inspectSite(
  input: { base: string; networkName: string | null },
  deps: { fetchImpl?: typeof fetch; runtime: RuntimeModules; timeoutMs?: number; maxBytes?: number; ask?: Ask },
): Promise<InspectOk | InspectFail>;
