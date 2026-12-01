export type Command = { id: string; label: string; hint: string; href: string };
export function buildCommands(input: { sites: { id: string; networkName: string; origin: string; verified: boolean }[]; currentSiteId: string | null }): Command[];
export function filterCommands(items: Command[], query: string): Command[];
