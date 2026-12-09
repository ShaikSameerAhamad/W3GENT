// W3GENT Events: OAuth 2.1 for MCP clients that can't send API keys (ChatGPT's connector takes only
// OAuth or no auth). No accounts: the person approves on W3GENT's page with this browser's
// workspace. Public clients registered dynamically, authorization code with PKCE S256 only, access
// tokens for an hour, refresh tokens for 30 days that rotate; reusing an old refresh token revokes
// the connection (a stolen token). Only hashes are stored. The only scope is "events".
import { json, err } from "./http.js";
import { hit, utcDay } from "./limits.js";
import { hashId, base64url } from "./crypto.js";
import { sha256hex, randomToken, endCredentialStatements } from "./events-auth.js";

const SCOPE = "events";
const ACCESS_S = 3600;
const REFRESH_MS = 30 * 86400000;
const CODE_MS = 10 * 60000;
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const publicOrigin = (env) => env?.PUBLIC_ORIGIN || "https://w3gent.vercel.app";
const later = (now, ms) => new Date(Date.parse(now) + ms).toISOString();

export const protectedResourceMetadata = (origin) => ({ resource: origin + "/mcp", authorization_servers: [origin], scopes_supported: [SCOPE], bearer_methods_supported: ["header"] });
export const authServerMetadata = (origin) => ({
  issuer: origin,
  authorization_endpoint: origin + "/oauth/authorize",
  token_endpoint: origin + "/oauth/token",
  registration_endpoint: origin + "/oauth/register",
  revocation_endpoint: origin + "/oauth/revoke",
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  scopes_supported: [SCOPE],
});
export const wwwAuthenticate = (env) => `Bearer resource_metadata="${publicOrigin(env)}/.well-known/oauth-protected-resource", scope="${SCOPE}"`;

function redirectOk(raw) {
  if (typeof raw !== "string" || raw.length > 300) return false;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.hash || u.username || u.password) return false;
  return u.protocol === "https:" || (u.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname));
}

const oauthJson = (body, status = 200) => {
  const r = json(body, status, true);
  r.headers.set("cache-control", "no-store");
  return r;
};
const oauthError = (error, status = 400) => oauthJson({ error }, status);

async function readBody(request) {
  const text = await request.text().catch(() => "");
  if (text.length > 8192) return null;
  if (text.trim().startsWith("{")) {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }
  return Object.fromEntries(new URLSearchParams(text));
}

export async function registerClient(db, env, request, now) {
  const day = utcDay(Date.parse(now));
  const ip = await hashId(env.BACKEND_KEY ?? "", request.headers.get("x-client-ip") || "unknown");
  if (!(await hit(db, "oauthreg:" + day, ip, Number(env.OAUTH_REGISTER_IP_DAY || 20), day)).ok) return oauthError("temporarily_unavailable", 429);
  const b = await readBody(request);
  const uris = b?.redirect_uris;
  if (!Array.isArray(uris) || uris.length < 1 || uris.length > 5 || !uris.every(redirectOk)) return oauthError("invalid_redirect_uri");
  const name = typeof b.client_name === "string" && b.client_name.trim() ? b.client_name.trim().slice(0, 80) : "An MCP client";
  const id = "occ_" + hex(6);
  await db.prepare("INSERT INTO oauth_clients(id, name, redirect_uris_json, created_at) VALUES(?,?,?,?)").bind(id, name, JSON.stringify(uris), now).run();
  return oauthJson({ client_id: id, client_name: name, redirect_uris: uris, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }, 201);
}

async function clientFor(db, clientId, redirectUri) {
  if (typeof clientId !== "string" || !/^occ_[0-9a-f]{12}$/.test(clientId)) return null;
  const c = await db.prepare("SELECT * FROM oauth_clients WHERE id=?").bind(clientId).first();
  if (!c || !JSON.parse(c.redirect_uris_json).includes(redirectUri)) return null;
  return c;
}

export async function describeClient(db, clientId, redirectUri) {
  const c = await clientFor(db, clientId, redirectUri);
  return c ? { name: c.name, redirectHost: new URL(redirectUri).host } : null;
}

export async function approve(db, workspaceId, p, now) {
  const c = await clientFor(db, p?.client_id, p?.redirect_uri);
  if (!c) return { error: "invalid_client" };
  if (p.response_type !== "code" || p.code_challenge_method !== "S256" || typeof p.code_challenge !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge)) return { error: "invalid_request" };
  if (p.scope !== undefined && p.scope !== null && p.scope !== "" && p.scope !== SCOPE) return { error: "invalid_scope" };
  const code = randomToken();
  await db.prepare("INSERT INTO oauth_codes(code_hash, client_id, workspace_id, redirect_uri, challenge, expires_at) VALUES(?,?,?,?,?,?)").bind(await sha256hex(code), c.id, workspaceId, p.redirect_uri, p.code_challenge, later(now, CODE_MS)).run();
  const u = new URL(p.redirect_uri);
  u.searchParams.set("code", code);
  if (typeof p.state === "string" && p.state) u.searchParams.set("state", p.state.slice(0, 500));
  return { redirect: u.toString() };
}

const pkce = async (verifier) => base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));

const RETRY_GRACE_MS = 60000;

async function issue(now) {
  const access = randomToken();
  const refresh = randomToken();
  return { access, refresh, accessHash: await sha256hex(access), refreshHash: await sha256hex(refresh), expires: later(now, ACCESS_S * 1000), refreshExpires: later(now, REFRESH_MS) };
}
const tokenBody = (t) => ({ access_token: t.access, token_type: "Bearer", expires_in: ACCESS_S, refresh_token: t.refresh, scope: SCOPE });

export async function token(db, request, now) {
  const b = await readBody(request);
  if (!b) return oauthError("invalid_request");
  if (b.grant_type === "authorization_code") {
    if (typeof b.code !== "string" || typeof b.code_verifier !== "string" || !/^[A-Za-z0-9._~-]{43,128}$/.test(b.code_verifier)) return oauthError("invalid_grant");
    const hash = await sha256hex(b.code);
    // Single use: taken and deleted in one statement, so two requests can't both redeem it.
    const row = await db.prepare("DELETE FROM oauth_codes WHERE code_hash=? RETURNING *").bind(hash).first();
    if (!row || row.expires_at <= now || row.client_id !== b.client_id || row.redirect_uri !== b.redirect_uri || (await pkce(b.code_verifier)) !== row.challenge) return oauthError("invalid_grant");
    const client = await db.prepare("SELECT name FROM oauth_clients WHERE id=?").bind(row.client_id).first();
    if (!client) return oauthError("invalid_grant");
    const t = await issue(now);
    await db
      .prepare("INSERT INTO event_credentials(id, workspace_id, kind, name, token_hash, refresh_hash, client_id, expires_at, refresh_expires_at, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
      .bind("oac_" + hex(6), row.workspace_id, "oauth", client.name, t.accessHash, t.refreshHash, row.client_id, t.expires, t.refreshExpires, now)
      .run();
    await db.prepare("UPDATE oauth_clients SET last_used_at=? WHERE id=?").bind(now, row.client_id).run();
    return oauthJson(tokenBody(t));
  }
  if (b.grant_type === "refresh_token") {
    if (typeof b.refresh_token !== "string" || b.refresh_token.length > 100) return oauthError("invalid_grant");
    const hash = await sha256hex(b.refresh_token);
    const row = await db.prepare("SELECT * FROM event_credentials WHERE kind='oauth' AND revoked_at IS NULL AND (refresh_hash=? OR prev_refresh_hash=?)").bind(hash, hash).first();
    if (!row || (b.client_id && b.client_id !== row.client_id)) return oauthError("invalid_grant");
    if (row.refresh_hash !== hash && row.rotated_at && Date.parse(row.rotated_at) > Date.parse(now) - RETRY_GRACE_MS) {
      // The same client retrying a refresh whose answer it never got: rotate again from that token.
      const t = await issue(now);
      const r = await db
        .prepare("UPDATE event_credentials SET token_hash=?, refresh_hash=?, expires_at=?, refresh_expires_at=? WHERE id=? AND prev_refresh_hash=? AND revoked_at IS NULL")
        .bind(t.accessHash, t.refreshHash, t.expires, t.refreshExpires, row.id, hash)
        .run();
      return r.meta.changes === 1 ? oauthJson(tokenBody(t)) : oauthError("invalid_grant");
    }
    if (row.refresh_hash !== hash) {
      // An old refresh token came back later: someone else may hold this connection. End it.
      await db.batch([...endCredentialStatements(db, row.id), db.prepare("UPDATE event_credentials SET revoked_at=?, token_hash=NULL, refresh_hash=NULL, prev_refresh_hash=NULL WHERE id=?").bind(now, row.id)]);
      return oauthError("invalid_grant");
    }
    if (row.refresh_expires_at <= now) return oauthError("invalid_grant");
    const t = await issue(now);
    const r = await db
      .prepare("UPDATE event_credentials SET token_hash=?, refresh_hash=?, prev_refresh_hash=?, rotated_at=?, expires_at=?, refresh_expires_at=? WHERE id=? AND refresh_hash=?")
      .bind(t.accessHash, t.refreshHash, hash, now, t.expires, t.refreshExpires, row.id, hash)
      .run();
    if (r.meta.changes !== 1) return oauthError("invalid_grant");
    return oauthJson(tokenBody(t));
  }
  return oauthError("unsupported_grant_type");
}

// RFC 7009: always 200; a token we know (access or refresh) ends its connection.
export async function revoke(db, request, now) {
  const b = await readBody(request);
  if (typeof b?.token === "string" && b.token.length <= 100) {
    const hash = await sha256hex(b.token);
    const row = await db.prepare("SELECT id FROM event_credentials WHERE kind='oauth' AND revoked_at IS NULL AND (token_hash=? OR refresh_hash=?)").bind(hash, hash).first();
    if (row) await db.batch([...endCredentialStatements(db, row.id), db.prepare("UPDATE event_credentials SET revoked_at=?, token_hash=NULL, refresh_hash=NULL, prev_refresh_hash=NULL WHERE id=?").bind(now, row.id)]);
  }
  return oauthJson({});
}

// The public half, under /public/agent/ (the site proxies /.well-known/… and /oauth/… here).
export async function oauthPublicRoute(request, env, path, now) {
  const origin = publicOrigin(env);
  if (request.method === "GET" && path === "/public/agent/oauth-meta/resource") return json(protectedResourceMetadata(origin), 200, true);
  if (request.method === "GET" && path === "/public/agent/oauth-meta/server") return json(authServerMetadata(origin), 200, true);
  if (request.method === "POST" && path === "/public/agent/oauth/register") return registerClient(env.DB, env, request, now);
  if (request.method === "POST" && path === "/public/agent/oauth/token") return token(env.DB, request, now);
  if (request.method === "POST" && path === "/public/agent/oauth/revoke") return revoke(env.DB, request, now);
  return null;
}

// The workspace half: the approve page reads the client and posts the person's Allow.
export async function oauthWorkspaceRoute(db, ws, request, path, now) {
  if (request.method === "GET" && path === "/events/oauth/client") {
    const q = new URL(request.url).searchParams;
    const d = await describeClient(db, q.get("client_id"), q.get("redirect_uri"));
    return d ? json({ ok: true, ...d }) : err("invalid_client", 400);
  }
  if (request.method === "POST" && path === "/events/oauth/approve") {
    const b = await request.json().catch(() => null);
    const out = await approve(db, ws.id, b, now);
    return out.error ? err(out.error, 400) : json({ ok: true, redirect: out.redirect });
  }
  return null;
}
