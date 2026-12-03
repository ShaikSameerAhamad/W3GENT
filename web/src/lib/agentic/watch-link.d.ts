export type WatchLink = { provider: string; actionName?: string; item: string; field: string; op: string; value: number; cadence: number };
export function parseWatchLink(search: string): WatchLink | null;
