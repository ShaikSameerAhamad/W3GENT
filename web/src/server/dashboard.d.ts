export type PublicDashboard = {
  ok: true;
  site: { name: string; origin: string; description: string };
  health: { checks: { id: string; status: string; detail: string }[]; checkedAt: string | null; verified: boolean; listed: boolean };
  generatedAt: string;
};
export function fetchPublicDashboard(
  token: string,
  opts?: { env?: Record<string, string | undefined>; fetchImpl?: typeof fetch; ip?: string; timeoutMs?: number },
): Promise<{ status: "ok"; data: PublicDashboard } | { status: "paused" | "not_found" | "unavailable" }>;
