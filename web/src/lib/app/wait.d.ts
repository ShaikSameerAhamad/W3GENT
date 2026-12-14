export type WaitExample = { id: "part" | "slot" | "screen"; provider: string; title: string; who: string; about: string; field: string; op: "gt" | "gte" | "equals" | "lte" | "lt"; value: number; hidden?: boolean; item?: string };
export type FeedItem = { key: string; values: Record<string, number | string | boolean> };
export function waitExamples(env?: { shop?: string; repair?: string }): WaitExample[];
export function itemName(key: string): string;
export function matchExample(watch: { provider: { origin: string }; field: string; op: string; value: number; itemValue: string }, examples: WaitExample[]): WaitExample | null;
export function stage(events: { latestAttempt?: { status: string } | null }[]): "waiting" | "alert" | "done" | "unknown";
export function watchBlock(declaration: unknown, origin: string, field: string): Record<string, unknown> | null;
export function countStep(step: "door" | "pick" | "start" | "alert" | "confirm", fetchImpl?: typeof fetch): Promise<unknown>;
