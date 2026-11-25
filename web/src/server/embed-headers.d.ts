export type EmbedView = {
  status: "active" | "paused" | "revoked" | "withdrawn" | "unavailable" | "not_found";
  provider?: { name: string; origin: string; networkUrl: string };
  capability?: { actionName: string; description: string; effect: "read" | "write" | "irreversible"; inputSchema: Record<string, unknown>; bridgeUrl: string };
  args?: Record<string, string | number | boolean | null>;
  frameAncestors?: string[] | "*";
  reuseBasis?: string | null;
};
export const EMBED_HEADER: string;
export function embedCsp(nonce: string, view: EmbedView | null, opts?: { localHost?: boolean; selfOrigin?: string }): string;
export function fetchEmbedView(token: string, opts?: { env?: Record<string, string | undefined>; fetchImpl?: typeof fetch; timeoutMs?: number }): Promise<EmbedView>;
export function encodeView(view: EmbedView): string | null;
export function decodeView(header: string | null): EmbedView | null;
