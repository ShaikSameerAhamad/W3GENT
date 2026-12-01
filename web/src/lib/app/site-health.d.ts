export type FilesCheck = { checks: { id: string; status: string; detail: string }[]; checkedAt: string | null } | null;
export type Health = { status: "unchecked" | "healthy" | "fix"; label: string; passed: number; total: number; firstFailure: { id: string; title: string; detail: string; fix: string } | null; checkedAt: string | null };
export const CHECK_FIXES: Record<string, string>;
export function checkTitle(id: string): string;
export function healthSummary(input: { filesCheck: FilesCheck }): Health;
export function nextMove(input: { filesCheck: FilesCheck; latestTest: { outcome: string } | null; capsCount: number; listed: boolean }): { id: string; text: string; cta: string; section: string } | null;
