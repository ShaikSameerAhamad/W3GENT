export type ExistingDeclaration = { status: "none" | "invalid" | "unavailable" } | { status: "found"; declaration: unknown };
export function addWatch(input: {
  existing: ExistingDeclaration;
  name: string;
  origin: string;
  networkUrl: string;
  actionName: string;
  feedUrl: string;
  itemKey: string;
  fields: string[];
}): { ok: true; declaration: unknown; replaced: boolean } | { ok: false; reason: string };
