// The activity log: what happened in a workspace, with secrets and personal data removed.
const SENSITIVE = /key|token|secret|password|auth|cookie|email|phone|proof/i;
const MAX_STRING = 200;
const MAX_KEYS = 20;

export function sanitizeDetail(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (Object.keys(out).length >= MAX_KEYS) break;
    if (SENSITIVE.test(k)) continue;
    if (v !== null && typeof v === "object") continue;
    if (typeof v === "string") out[k] = v.length > MAX_STRING ? v.slice(0, MAX_STRING - 1) + "…" : v;
    else if (typeof v === "number" || typeof v === "boolean" || v === null) out[k] = v;
  }
  return out;
}

export async function recordActivity(db, workspaceId, kind, detail, nowIso) {
  await db
    .prepare("INSERT INTO activity(workspace_id, kind, detail, at) VALUES(?,?,?,?)")
    .bind(workspaceId, String(kind), JSON.stringify(sanitizeDetail(detail)), nowIso)
    .run();
}

export async function listActivity(db, workspaceId, limit) {
  const rows = await db
    .prepare("SELECT id, kind, detail, at FROM activity WHERE workspace_id=? ORDER BY at DESC, id DESC LIMIT ?")
    .bind(workspaceId, limit)
    .all();
  return rows.results.map((r) => ({ id: r.id, kind: r.kind, detail: JSON.parse(r.detail), at: r.at }));
}

export function clampLimit(raw) {
  const n = Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n)) return 50;
  return Math.min(100, Math.max(1, n));
}
