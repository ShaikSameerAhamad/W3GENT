export const PREVIEW_PURPOSE: string;
export type WatchDecl = { feed_url: string; item_key: string; safe_fields: { name: string; type: string }[]; min_poll_interval_seconds: number; followup_action?: string };
export function previewFeed(
  watchDecl: WatchDecl,
  deps: { ask: (origin: string, purpose: string) => Promise<boolean>; fetchImpl?: typeof fetch },
): Promise<{ ok: true; items: { key: string; values: Record<string, number | string | boolean> }[]; top: { currency?: string; updatedAt?: string } } | { ok: false; reason: "consent_denied" | "feed_unavailable" | "invalid_feed" }>;
