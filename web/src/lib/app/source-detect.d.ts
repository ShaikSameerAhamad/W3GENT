export type FeedSummary = { actionName: string; itemKey: string; fields: string[]; cadences: number[]; followupAction: string | null; items?: Record<string, string | number>[] };
export type Detected =
  | { kind: "feed"; provider: { name: string; origin: string }; feeds: FeedSummary[]; items: Record<string, string | number>[] }
  | { kind: "woo"; url: string; product: Record<string, unknown> }
  | { kind: "none"; reason: "address" | "unavailable" | "not_watchable" };
export function detectSource(input: string, fetchImpl?: typeof fetch): Promise<Detected>;
