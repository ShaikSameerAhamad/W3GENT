export type PresentedRow = { cells: string[]; raw: Record<string, unknown>; enabled: boolean };
export type Presented = { facts: [string, string][]; table: { columns: string[]; rows: PresentedRow[] } | null; note: string | null; empty: boolean; refused: boolean };
export function presentResult(value: unknown): Presented;
export function labelOf(key: string): string;
