export const SCREEN_SKU: string;
type Item = { key: string; values?: Record<string, unknown> };
export function visitDate(now?: number): string;
export function bothShopsQuestion(date: string): string;
export function bookingRequest(date: string): string;
export function partFacts(items: Item[]): { sku: string; stock: unknown; price: unknown } | null;
export function slotFacts(items: Item[]): unknown;
