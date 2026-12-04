export type WaitExample = { id: "part" | "slot"; provider: string; title: string; who: string; about: string; field: string; op: "gt" | "gte" | "equals" | "lte" | "lt"; value: number; demoItem?: boolean; item?: string };
export type FeedItem = { key: string; values: Record<string, number | string | boolean> };
export function waitExamples(env?: { shop?: string; repair?: string }): WaitExample[];
export function isDemoItem(key: string): boolean;
export function pickDemoItem(items: FeedItem[], field: string, random?: () => number): FeedItem | null;
export function itemName(key: string): string;
export function matchExample(watch: { provider: { origin: string }; field: string; op: string; value: number; itemValue: string }, examples: WaitExample[]): WaitExample | null;
export function stage(events: { latestAttempt?: { status: string } | null }[]): "waiting" | "alert" | "done" | "unknown";
export function countStep(step: "door" | "pick" | "start" | "alert" | "confirm", fetchImpl?: typeof fetch): Promise<unknown>;
