export type ConnectionExport = { linksJson: { version: 1; networks: Record<string, Record<string, string>> }; allowedPeers: string[]; toolRef: string; linkLabel: Record<string, string>; writesNote: string };
export function buildConnectionExport(from: { networkName: string; origin: string }, to: { networkUrl: string; origin: string; networkName: string; label: string }): ConnectionExport;
