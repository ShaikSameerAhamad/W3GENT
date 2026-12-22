export interface BridgeClient {
  connect(popup?: boolean, signal?: AbortSignal): Promise<void>;
  request(type: string, payload?: unknown): Promise<unknown>;
  dispose(): void;
}
export type BridgeClientClass = new (url: string, brand?: string) => BridgeClient;
export type ResultRow = { label: string; value: string };
export type ReadResult = { ok: true; rows: ResultRow[]; value: unknown } | { ok: false; reason: "not_shared" | "effect_changed" | "bridge_unavailable" | "failed" | "cancelled"; detail?: string };
export type WriteResult = { outcome: "confirmed" | "cancelled" | "failed" | "unknown"; reference?: string; summary?: string; detail?: string; verifyUrl?: string };
export function runRead(opts: { bridgeUrl: string; actionName: string; effect: string; args: Record<string, unknown>; Client: BridgeClientClass; signal?: AbortSignal; retryMs?: number }): Promise<ReadResult>;
export function runWrite(opts: { bridgeUrl: string; actionName: string; args: Record<string, unknown>; requestedFrom: string | null; Client: BridgeClientClass }): Promise<WriteResult>;
export function classifyWrite(v: unknown): WriteResult;
export function viewerFields<T extends { name: string }>(fields: T[]): T[];
export function flattenResult(value: unknown): ResultRow[];
export function eventBody(kind: string, framed: boolean): { kind: string; via: "embed" | "link" };
