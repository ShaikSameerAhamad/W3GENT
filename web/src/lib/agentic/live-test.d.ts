export type Step = { kind: string; phase: string; origin?: string; peerOrigin?: string; network?: string; agent?: string; tool?: string; ms?: number; ok?: boolean; error?: string; note?: string };
export type LiveTestResult = { outcome: "passed" | "failed"; reason: string | null; reply: string | null; steps: Step[]; startedAt: string; endedAt: string };
export const PROBE: string;
export const PRIVATE_PROBE_KEY: string;
export function classifyError(err: unknown): string;
export function runLiveTest(
  networkUrl: string,
  deps: { createEngine: () => Promise<unknown>; deadlineMs?: number; onStep?: (step: Step) => void; ask?: (origin: string, purpose: string) => Promise<boolean>; question?: string; replyMax?: number },
): Promise<LiveTestResult>;
export function createBrowserEngine(): Promise<unknown>;
