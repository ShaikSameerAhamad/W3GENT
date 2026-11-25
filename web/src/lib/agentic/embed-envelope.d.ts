export const PROTOCOL: "w3gent.embed/v1";
export const STATUSES: string[];
export function acceptHello(event: MessageEvent, opts: { parent: unknown; allowed: string[] | "*"; allowLoopback?: boolean }): string | null;
export function guessHost(loc: { ancestorOrigins?: ArrayLike<string> }, allowed: string[] | "*", opts?: { allowLoopback?: boolean }): string | null;
export function post(target: { postMessage(msg: unknown, origin: string): void }, origin: string, type: "ready" | "resize" | "status", nonce: string, data?: { status?: string; height?: number }): void;
