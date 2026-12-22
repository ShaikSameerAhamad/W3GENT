export type WidgetPart = {
  status: "active" | "withdrawn" | "paused" | "revoked" | "unavailable";
  provider: { name: string; origin: string; networkUrl: string | null };
  read: { capability: { actionName: string; description: string; effect: "read"; inputSchema: Record<string, unknown>; bridgeUrl: string }; name: string; args: Record<string, string | number | boolean | null> } | null;
  book: { capability: { actionName: string; description: string; effect: "write" | "irreversible"; inputSchema: Record<string, unknown>; bridgeUrl: string }; name: string; origins: string[] | "*" } | null;
  alert: { provider: string; actionName: string; itemKey: string; item: string; field: string; op: string; value: number; followup: string | null } | null;
};
export function bookMode(part: WidgetPart, opts: { framed: boolean; host: string | null; selfOrigin: string }): "here" | "elsewhere" | "none";
export function partState(result: { ok: boolean; reason?: string; value?: unknown } | undefined): "loading" | "ok" | "empty" | "unreachable" | "off";
export function alertWords(a: { field: string; op: string; value: number }): string;
export function readArgsFor(part: WidgetPart, now?: Date): Record<string, unknown>;
export function priceOf(value: unknown): number | null;
export function whenOf(value: unknown): string | null;
export function missingInputs(schema: unknown, args: Record<string, unknown> | undefined): string[];
