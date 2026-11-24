export const COMPARE_PURPOSE: string;
export type CompareResult = { networkUrl: string; name: string; outcome: "answered" | "failed" | "declined"; answer: string | null; reason: string | null; ms: number };
export function runCompare(
  sites: { networkUrl: string; name: string; origin: string }[],
  question: string,
  deps: { ask: (origin: string, purpose: string) => Promise<boolean>; runOne: (networkUrl: string, question: string) => Promise<{ outcome: string; reason: string | null; reply: string | null }> },
): Promise<CompareResult[]>;
