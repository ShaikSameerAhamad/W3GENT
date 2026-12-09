// W3GENT Events: who is calling. An API key (`w3k_…`, made on Settings, shown once) or an OAuth
// access token (oauth.js) identifies one workspace, for events methods only. Only SHA-256 hashes
// are stored. Revoking a key or a connection ends the webhooks it made.
import { json, err } from "./http.js";
import { base64url } from "./crypto.js";

const MAX_KEYS = 5;
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256hex = async (s) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s)))));
export const randomToken = (n = 32) => base64url(crypto.getRandomValues(new Uint8Array(n)));
const newId = (prefix) => prefix + hex(crypto.getRandomValues(new Uint8Array(6)));

export async function resolvePrincipal(db, authorization, now) {
  const m = typeof authorization === "string" ? authorization.match(/^Bearer ([A-Za-z0-9_-]{20,100})$/i) : null;
  if (!m) return null;
  const row = await db.prepare("SELECT id, workspace_id, kind, expires_at, last_used_day, client_id FROM event_credentials WHERE token_hash=? AND revoked_at IS NULL").bind(await sha256hex(m[1])).first();
  if (!row || (row.expires_at && row.expires_at <= now)) return null;
  const day = now.slice(0, 10);
  if (row.last_used_day !== day) {
    await db.prepare("UPDATE event_credentials SET last_used_day=? WHERE id=?").bind(day, row.id).run();
    if (row.client_id) await db.prepare("UPDATE oauth_clients SET last_used_at=? WHERE id=?").bind(now, row.client_id).run();
  }
  return { workspaceId: row.workspace_id, credentialId: row.id, kind: row.kind };
}

// The statements that end everything a credential made (its webhooks and their queue).
export const endCredentialStatements = (db, credentialId) => [
  db.prepare("DELETE FROM webhook_deliveries WHERE subscription_id IN (SELECT id FROM event_subscriptions WHERE credential_id=?)").bind(credentialId),
  db.prepare("DELETE FROM event_subscriptions WHERE credential_id=?").bind(credentialId),
];

export async function revokeCredential(db, workspaceId, id, now) {
  const row = await db.prepare("SELECT id FROM event_credentials WHERE id=? AND workspace_id=? AND revoked_at IS NULL").bind(id, workspaceId).first();
  if (!row) return false;
  await db.batch([...endCredentialStatements(db, id), db.prepare("UPDATE event_credentials SET revoked_at=?, token_hash=NULL, refresh_hash=NULL WHERE id=?").bind(now, id)]);
  return true;
}

export const forgetEvents = (db, ws) => [
  db.prepare("DELETE FROM webhook_deliveries WHERE subscription_id IN (SELECT id FROM event_subscriptions WHERE workspace_id=?)").bind(ws.id),
  db.prepare("DELETE FROM event_subscriptions WHERE workspace_id=?").bind(ws.id),
  db.prepare("DELETE FROM event_credentials WHERE workspace_id=?").bind(ws.id),
  db.prepare("DELETE FROM oauth_codes WHERE workspace_id=?").bind(ws.id),
];

async function listCredentials(db, ws) {
  const creds = (
    await db
      .prepare("SELECT c.id, c.kind, c.name, c.created_at, c.last_used_day, (SELECT COUNT(*) FROM event_subscriptions s WHERE s.credential_id=c.id) AS subscriptions FROM event_credentials c WHERE c.workspace_id=? AND c.revoked_at IS NULL ORDER BY c.created_at")
      .bind(ws.id)
      .all()
  ).results;
  const subs = (
    await db.prepare("SELECT id, credential_id, name, url_host, expires_at, last_result, last_at, ended_reason FROM event_subscriptions WHERE workspace_id=? ORDER BY created_at").bind(ws.id).all()
  ).results;
  const pick = ({ id, name, created_at, last_used_day, subscriptions }) => ({ id, name, created_at, last_used_day, subscriptions: Number(subscriptions) });
  return {
    ok: true,
    keys: creds.filter((c) => c.kind === "key").map(pick),
    apps: creds.filter((c) => c.kind === "oauth").map(pick),
    subscriptions: subs.map((s) => ({ id: s.id, credential: s.credential_id, name: s.name, url_host: s.url_host, expires_at: s.expires_at, last_result: s.last_result, last_at: s.last_at, ended_reason: s.ended_reason })),
  };
}

export async function eventsAuthRoute(db, ws, request, path, now) {
  if (request.method === "GET" && path === "/events/credentials") return json(await listCredentials(db, ws));
  if (request.method === "POST" && path === "/events/keys") {
    const b = await request.json().catch(() => null);
    const name = typeof b?.name === "string" ? b.name.trim() : "";
    if (!name || name.length > 60) return err("invalid_name", 400);
    const n = await db.prepare("SELECT COUNT(*) AS n FROM event_credentials WHERE workspace_id=? AND kind='key' AND revoked_at IS NULL").bind(ws.id).first();
    if (Number(n.n) >= MAX_KEYS) return err("key_limit", 409);
    const key = "w3k_" + randomToken();
    const id = newId("key_");
    await db.prepare("INSERT INTO event_credentials(id, workspace_id, kind, name, token_hash, created_at) VALUES(?,?,?,?,?,?)").bind(id, ws.id, "key", name, await sha256hex(key), now).run();
    return json({ ok: true, id, key });
  }
  let m = path.match(/^\/events\/credentials\/(key_[0-9a-f]{12}|oac_[0-9a-f]{12})$/);
  if (request.method === "DELETE" && m) return (await revokeCredential(db, ws.id, m[1], now)) ? json({ ok: true }) : err("not_found", 404);
  m = path.match(/^\/events\/subscriptions\/(sub_[0-9a-f]{12})$/);
  if (request.method === "DELETE" && m) {
    const own = await db.prepare("SELECT id FROM event_subscriptions WHERE id=? AND workspace_id=?").bind(m[1], ws.id).first();
    if (!own) return err("not_found", 404);
    await db.batch([db.prepare("DELETE FROM webhook_deliveries WHERE subscription_id=?").bind(m[1]), db.prepare("DELETE FROM event_subscriptions WHERE id=?").bind(m[1])]);
    return json({ ok: true });
  }
  return null;
}
