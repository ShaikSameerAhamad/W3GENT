export type PickFields = { price?: { amount: number; currency: string }; when?: { days: number } | { at: string } };
export type Pick = { siteName: string; item: string; fields: PickFields; sourceTime: string | null };
export declare function pickFields(item: Record<string, unknown>, watch: { safe_fields?: { name: string; type: string }[] } | null, feed: { currency?: unknown } | null): PickFields;
export declare function compareRows(picks: Pick[]): { price: (string | null)[]; when: (string | null)[]; together: { total: string; doneBy: string } | null };
