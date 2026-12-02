export const RECHECK_PURPOSE: string;
type WatchLike = { feedUrl: string; itemKey: string; itemValue: string; field: string; op: string; value: number };
export function readFeedItem(feedText: string, itemKey: string, itemValue: string, field: string): { ok: true; value: number; revision: string | null; sourceTime: string | null } | { ok: false; reason: string };
export function evaluate(condition: { op: string; value: number }, observed: number): boolean;
export function recheck(
  watch: WatchLike,
  deps: { ask: (origin: string, purpose: string) => Promise<boolean>; fetchImpl?: typeof fetch },
): Promise<{ ok: true; value: number; trueNow: boolean; sourceTime: string | null; revision: string | null } | { ok: false; reason: string }>;
export function prefillArgs(schema: unknown, watch: { itemKey: string; itemValue: string }): Record<string, string>;
