import type { Analytics } from "@/components/app/o2-types";
export type ExampleSite = { name: string; origin: string; description: string; health: "healthy" | "failing"; checks: { id: string; status: string; detail?: string }[]; checkedAt: string | null; verified: boolean; listed: boolean; analytics: Analytics };
export declare function exampleToken(env: Record<string, string | undefined> | undefined): string | null;
export declare function exampleSite(result: { status: string; data?: unknown } | null): ExampleSite | null;
export declare function exampleFor(env: Record<string, string | undefined> | undefined, fetcher: (token: string) => Promise<{ status: string; data?: unknown }>): Promise<ExampleSite | null>;
