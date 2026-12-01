import { jcs } from "./jcs.js";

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

// Each record's hash covers the one before (Plan 7b, design §7.14): SHA-256 of
// JCS({ workspace, kind, detail, at, prev }). A change to an earlier record then shows. It is
// W3GENT's own record, not a third-party attestation.
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const chainHash = async (workspace, kind, detail, at, prev) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jcs({ workspace, kind, detail, at, prev }))));
const LAST = "SELECT hash FROM activity WHERE workspace_id=? AND hash IS NOT NULL ORDER BY id DESC LIMIT 1";

export async function recordActivity(db, workspaceId, kind, detail, nowIso) {
  const clean = sanitizeDetail(detail);
  const text = JSON.stringify(clean);
  // The insert lands only if no other record was chained meanwhile; otherwise read again and retry.
  for (let attempt = 0; attempt < 5; attempt++) {
    const prev = (await db.prepare(LAST).bind(workspaceId).first())?.hash ?? null;
    const hash = await chainHash(workspaceId, String(kind), clean, nowIso, prev);
    const r = await db
      .prepare(`INSERT INTO activity(workspace_id, kind, detail, at, prev_hash, hash) SELECT ?,?,?,?,?,? WHERE (${LAST}) IS ?`)
      .bind(workspaceId, String(kind), text, nowIso, prev, hash, workspaceId, prev)
      .run();
    if (r.meta.changes) return;
  }
  throw new Error("activity chain busy");
}

// Recomputes the chain from its first hashed record. brokenAt is the first record that doesn't match.
// Checks the newest `limit` hashed records (all of them by default): each must hash to itself and
// link to the one before; the oldest checked links to whatever came before it.
export async function verifyChain(db, workspaceId, { limit = 2000 } = {}) {
  const count = Number((await db.prepare("SELECT COUNT(*) AS n FROM activity WHERE workspace_id=? AND hash IS NOT NULL").bind(workspaceId).first()).n);
  const firstAt = (await db.prepare("SELECT at FROM activity WHERE workspace_id=? AND hash IS NOT NULL ORDER BY id LIMIT 1").bind(workspaceId).first())?.at ?? null;
  const rows = (await db.prepare("SELECT * FROM (SELECT id, kind, detail, at, prev_hash, hash FROM activity WHERE workspace_id=? AND hash IS NOT NULL ORDER BY id DESC LIMIT ?) ORDER BY id").bind(workspaceId, limit).all()).results;
  let prev = rows.length && rows.length < count ? rows[0].prev_hash : null;
  for (const r of rows) {
    let detail;
    try {
      detail = JSON.parse(r.detail);
    } catch {
      return { ok: true, count, checked: rows.length, head: null, startedAt: firstAt, intact: false, brokenAt: r.id };
    }
    const expect = await chainHash(workspaceId, r.kind, detail, r.at, prev);
    if (r.prev_hash !== prev || r.hash !== expect) return { ok: true, count, checked: rows.length, head: null, startedAt: firstAt, intact: false, brokenAt: r.id };
    prev = r.hash;
  }
  return { ok: true, count, checked: rows.length, head: prev ? "sha256:" + prev : null, startedAt: firstAt, intact: true, brokenAt: null };
}

export async function exportActivity(db, workspaceId) {
  const rows = (await db.prepare("SELECT id, kind, detail, at, prev_hash, hash FROM (SELECT * FROM activity WHERE workspace_id=? ORDER BY id DESC LIMIT 1000) ORDER BY id").bind(workspaceId).all()).results;
  return { workspace: workspaceId, records: rows.map((r) => ({ id: r.id, kind: r.kind, detail: JSON.parse(r.detail), at: r.at, prev_hash: r.prev_hash, hash: r.hash })) };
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

// The newest record's hash ("sha256:<hex>"), or null: what a receipt export is anchored to.
export async function chainHead(db, workspaceId) {
  const h = (await db.prepare(LAST).bind(workspaceId).first())?.hash;
  return h ? "sha256:" + h : null;
}
