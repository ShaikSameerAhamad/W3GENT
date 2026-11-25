export type IndexEntry = {
  name: string;
  url: string;
  networkUrls: string[];
  description: string;
  sources: ("directory" | "listed")[];
  ownerVerified: boolean;
  verifiedAt: string | null;
  filesCheckedAt: string | null;
  filesCheck: "passed" | "failed" | null;
  nanda: { listed: boolean; domainVerified: boolean };
};
export function shuffleWithSeed<T extends Pick<IndexEntry, "url" | "networkUrls">>(entries: T[], seed: string): T[];
export function applyFilters<T extends IndexEntry>(entries: T[], f?: { source?: "directory" | "listed"; verifiedOnly?: boolean; nandaOnly?: boolean; text?: string }): T[];
export function whyHere(e: IndexEntry): string[];
export const ORDER_SEED_KEY: string;
export function orderSeed(opts?: { replace?: boolean }): string;
