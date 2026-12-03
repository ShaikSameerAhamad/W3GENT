export type Ensured = { status: number; body: { ok?: boolean; pending?: boolean; workspaceId?: string; reason?: string } | null };
export function createEnsure(fetchImpl?: typeof fetch): () => Promise<Ensured>;
export const ensureWorkspace: () => Promise<Ensured>;
