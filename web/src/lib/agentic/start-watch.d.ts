export const HOLD_MS: number;
export const CANCELLED: string;
export const UNKNOWN: string;
export type StartArgs = { provider: string; actionName?: string; item: string; field: string; op: "gt" | "gte" | "equals" | "lte" | "lt"; value: number; cadence: number };
export type StartResult =
  | { ok: true; watchId: string; summary: string; alertsInThisBrowser: boolean; manage: string }
  | { ok: false; reason: string; code?: string; outcome?: "unknown" };
export type StartSpec = { heading: string; intro: string; title: string; current: string; baseline: string | null; alerts: "on" | "offer" | "page"; every: string };
export function startSpec(draft: unknown, callerHost: string, alerts: StartSpec["alerts"]): StartSpec;
export const StartWatch: {
  start(
    args: StartArgs,
    context: { callerOrigin: string },
    opts: {
      fetchImpl?: typeof fetch;
      render: (spec: StartSpec, handlers: { onConfirm(o: { alertMe: boolean }): Promise<void>; onCancel(): void }) => { showDone(d: unknown, onClose: () => void): void; showError(m: string, o?: { final?: boolean }): void };
      win?: unknown;
      holdMs?: number;
      origin?: string;
      host?: string;
      push?: { state(): Promise<string>; subscribe(): Promise<{ ok: boolean }> };
    },
  ): Promise<StartResult>;
};
