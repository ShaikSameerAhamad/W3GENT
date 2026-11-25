import type { BridgeClientClass } from "./embed-run.js";
export const CAPTURE_PURPOSE: string;
export type CatalogEntry = { name: string; description?: string; effect: string; availability?: string; inputSchema: Record<string, unknown> };
export function captureCapabilities(
  site: { networkUrl: string; origin: string },
  deps: { ask: (origin: string, purpose: string) => Promise<boolean>; fetchImpl?: typeof fetch; Client: BridgeClientClass },
): Promise<
  | { ok: true; bridgeUrl: string; providerName: string; catalog: CatalogEntry[]; manifestDeclaration: Record<string, unknown> | null; declarationMismatch: boolean }
  | { ok: false; reason: "consent_denied" | "no_bridge" | "bridge_unavailable" | "manifest_unavailable" }
>;
export function declarationStatus(capabilities: { basis: string }[]): "declared" | "none" | "invalid" | "unavailable" | "other_network" | null;
