export const RELATIVE_DAYS: string[];
export function isDateField(name: string, schema: unknown): boolean;
export function resolveDays(args: Record<string, unknown>, schema: unknown, now?: Date): Record<string, unknown>;
export function bookArgs(readArgs: Record<string, unknown>, row: Record<string, unknown> | null, writeSchema: unknown): { args: Record<string, unknown>; missing: string[] };
export function togetherLine(parts: { name: string; price: number | null; when: string | null }[]): string | null;
