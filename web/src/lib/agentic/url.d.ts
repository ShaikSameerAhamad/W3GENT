export type ParsedSite =
  | { ok: true; origin: string; base: string; networkName: string | null; networkUrl: string | null }
  | { ok: false; reason: "https_required" | "invalid_url"; detail?: string };
export function parseSiteInput(input: string): ParsedSite;
