// Per-browser workspaces. The browser holds a random secret in an httpOnly cookie;
// the Worker stores only its SHA-256, so a database leak doesn't hand out workspaces.
const enc = new TextEncoder();

export function validSecret(s) {
  return typeof s === "string" && /^[A-Za-z0-9_-]{43}$/.test(s);
}

export async function hashSecret(s) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return "ws_" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// INSERT OR IGNORE on the unique hash makes concurrent first visits converge on one row.
export async function ensureWorkspace(db, secret, nowIso) {
  const hash = await hashSecret(secret);
  const inserted = await db
    .prepare("INSERT OR IGNORE INTO workspaces(id, secret_hash, created_at, last_seen) VALUES(?,?,?,?)")
    .bind(newId(), hash, nowIso, nowIso)
    .run();
  const row = await db.prepare("SELECT id FROM workspaces WHERE secret_hash=?").bind(hash).first();
  return { id: row.id, created: inserted.meta.changes === 1 };
}

export async function resolveWorkspace(db, secret, nowIso) {
  const hash = await hashSecret(secret);
  const row = await db.prepare("SELECT id, created_at FROM workspaces WHERE secret_hash=?").bind(hash).first();
  if (!row) return null;
  await db.prepare("UPDATE workspaces SET last_seen=? WHERE id=?").bind(nowIso, row.id).run();
  return { id: row.id, createdAt: row.created_at };
}
