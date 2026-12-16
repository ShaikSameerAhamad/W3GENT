export declare const CATEGORIES: readonly string[];
export declare function filterIndex<E extends { name: string; description?: string; sources?: string[]; category?: string | null; capabilities?: string[]; nanda?: { listed: boolean } }>(
  entries: E[],
  opts: { q?: string; category?: string | null; source?: "all" | "listed" | "directory" | "nanda" },
): { shown: E[]; uncategorised: number };
