export const KIT_VERSION: string;
export type KitFile = { path: string; text: string };
export type KitChoices = { reuse?: Record<string, "none" | "read" | "write">; watch?: { actionName: string; feedUrl: string; itemKey: string; fields: string[] } | null };
export function buildKit(o: {
  site: { origin: string; networkUrl: string; networkName: string; networkHash: string; snapshot?: unknown };
  caps: { actionName: string; description: string; effect: string; inputSchema: unknown }[];
  key: string | null;
  date: string;
  declaration?: KitChoices;
}): { files: KitFile[] };
export function zipStored(files: KitFile[]): Uint8Array<ArrayBuffer>;
