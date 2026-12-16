export const STORE: string;
export function urlBase64ToUint8Array(s: string): Uint8Array;
export function pushSupport(win?: unknown): "supported" | "unsupported" | "denied";
export function subscribe(opts?: { win?: unknown; fetchImpl?: typeof fetch }): Promise<{ ok: true; id: string } | { ok: false; reason: string }>;
export function subscribeWithin(ms: number, opts?: { win?: unknown; fetchImpl?: typeof fetch }): Promise<{ ok: true; id: string } | { ok: false; reason: string }>;
export function unsubscribe(opts?: { win?: unknown; fetchImpl?: typeof fetch }): Promise<{ ok: true }>;
export function pushState(win?: unknown, opts?: { fetchImpl?: typeof fetch }): Promise<"on" | "off" | "unsupported" | "denied">;
