// W3GENT Events: OAuth 2.1 for MCP clients (ChatGPT and others), approved by the browser's
// workspace. Public clients, PKCE S256, rotating refresh tokens, scope "events" only.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, KEY, S1 } from "./helpers.mjs";
import { resolvePrincipal } from "../src/events-auth.js";
import { token } from "../src/oauth.js";

const ORIGIN = "https://w3gent.vercel.app";
const REDIRECT = "https://chatgpt.com/connector_platform_oauth_redirect";
const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, opts);
const ws = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });
const form = (e, path, fields) =>
  callWorker(worker, e, "POST", path, { body: new URLSearchParams(fields).toString(), headers: { "content-type": "application/x-www-form-urlencoded", "x-client-ip": "198.51.100.7" } });
const b64u = (bytes) => Buffer.from(bytes).toString("base64url");
const VERIFIER = "v".repeat(20) + "-._~" + "A".repeat(30);
const challenge = async (v) => b64u(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v))));

async function register(e, body = { client_name: "ChatGPT", redirect_uris: [REDIRECT] }) {
  return call(e, "POST", "/public/agent/oauth/register", { body, headers: { "x-client-ip": "198.51.100.7" } });
}
async function flow(e) {
  await ws(e, "POST", "/workspace/ensure");
  const client = (await register(e)).json;
  const approve = await ws(e, "POST", "/events/oauth/approve", { body: { client_id: client.client_id, redirect_uri: REDIRECT, code_challenge: await challenge(VERIFIER), code_challenge_method: "S256", state: "st8", scope: "events", response_type: "code" } });
  const u = new URL(approve.json.redirect);
  return { client, code: u.searchParams.get("code"), state: u.searchParams.get("state") };
}
const exchange = (e, client, code, extra = {}) => form(e, "/public/agent/oauth/token", { grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: client.client_id, code_verifier: VERIFIER, ...extra });

test("metadata names the endpoints, PKCE S256 and the events scope", async () => {
  const e = env();
  const pr = (await call(e, "GET", "/public/agent/oauth-meta/resource")).json;
  assert.deepEqual(pr, { resource: ORIGIN + "/mcp", authorization_servers: [ORIGIN], scopes_supported: ["events"], bearer_methods_supported: ["header"] });
  const as = (await call(e, "GET", "/public/agent/oauth-meta/server")).json;
  assert.equal(as.issuer, ORIGIN);
  assert.equal(as.authorization_endpoint, ORIGIN + "/oauth/authorize");
  assert.equal(as.token_endpoint, ORIGIN + "/oauth/token");
  assert.equal(as.registration_endpoint, ORIGIN + "/oauth/register");
  assert.equal(as.revocation_endpoint, ORIGIN + "/oauth/revoke");
  assert.deepEqual(as.code_challenge_methods_supported, ["S256"]);
  assert.deepEqual(as.grant_types_supported, ["authorization_code", "refresh_token"]);
  assert.deepEqual(as.token_endpoint_auth_methods_supported, ["none"]);
  assert.deepEqual(as.scopes_supported, ["events"]);
});

test("registration takes https or loopback redirects only", async () => {
  const e = env();
  for (const bad of [["javascript:alert(1)"], ["http://example.com/cb"], [], Array(6).fill(REDIRECT)]) {
    assert.equal((await register(e, { client_name: "X", redirect_uris: bad })).status, 400, JSON.stringify(bad));
  }
  const ok = await register(e, { client_name: "Local", redirect_uris: ["http://127.0.0.1:3333/cb", REDIRECT] });
  assert.equal(ok.status, 201);
  assert.match(ok.json.client_id, /^occ_[0-9a-f]{12}$/);
  assert.equal(ok.json.token_endpoint_auth_method, "none");
});

test("the approve page learns the client's own name and redirect host, only for a registered redirect", async () => {
  const e = env();
  await ws(e, "POST", "/workspace/ensure");
  const { client_id } = (await register(e)).json;
  const d = await ws(e, "GET", `/events/oauth/client?client_id=${client_id}&redirect_uri=${encodeURIComponent(REDIRECT)}`);
  assert.deepEqual(d.json, { ok: true, name: "ChatGPT", redirectHost: "chatgpt.com" });
  assert.equal((await ws(e, "GET", `/events/oauth/client?client_id=${client_id}&redirect_uri=${encodeURIComponent("https://evil.example/cb")}`)).status, 400);
});

test("register → approve → token gives a working access token and a refresh token", async () => {
  const e = env();
  const { client, code, state } = await flow(e);
  assert.equal(state, "st8");
  const t = await exchange(e, client, code);
  assert.equal(t.status, 200);
  assert.equal(t.headers.get("cache-control"), "no-store");
  assert.equal(t.json.token_type, "Bearer");
  assert.equal(t.json.expires_in, 3600);
  assert.equal(t.json.scope, "events");
  const p = await resolvePrincipal(e.DB, "Bearer " + t.json.access_token, new Date().toISOString());
  assert.equal(p.kind, "oauth");
  const list = (await ws(e, "GET", "/events/credentials")).json;
  assert.equal(list.apps[0].name, "ChatGPT");
});

test("a wrong verifier, a reused code, an expired code or another redirect is invalid_grant", async () => {
  const e = env();
  const a = await flow(e);
  assert.equal((await exchange(e, a.client, a.code, { code_verifier: "w".repeat(50) })).json.error, "invalid_grant");
  const b = await flow(e);
  assert.equal((await exchange(e, b.client, b.code)).status, 200);
  assert.equal((await exchange(e, b.client, b.code)).json.error, "invalid_grant");
  const c = await flow(e);
  e.DB.raw.prepare("UPDATE oauth_codes SET expires_at='2000-01-01T00:00:00.000Z'").run();
  assert.equal((await exchange(e, c.client, c.code)).json.error, "invalid_grant");
  const d = await flow(e);
  assert.equal((await exchange(e, d.client, d.code, { redirect_uri: "https://other.example/cb" })).json.error, "invalid_grant");
  assert.equal((await form(e, "/public/agent/oauth/token", { grant_type: "password" })).json.error, "unsupported_grant_type");
});

test("approve refuses a plain challenge, another scope, or a redirect it wasn't registered with", async () => {
  const e = env();
  await ws(e, "POST", "/workspace/ensure");
  const { client_id } = (await register(e)).json;
  const base = { client_id, redirect_uri: REDIRECT, code_challenge: await challenge(VERIFIER), code_challenge_method: "S256", state: "s", scope: "events", response_type: "code" };
  for (const over of [{ code_challenge_method: "plain" }, { scope: "events admin" }, { redirect_uri: "https://evil.example/" }, { response_type: "token" }, { code_challenge: "" }]) {
    assert.equal((await ws(e, "POST", "/events/oauth/approve", { body: { ...base, ...over } })).status, 400, JSON.stringify(over));
  }
});

test("a refresh rotates both tokens; reusing an old refresh token revokes the connection and its webhooks", async () => {
  const e = env();
  const { client, code } = await flow(e);
  const t1 = (await exchange(e, client, code)).json;
  const t2 = (await form(e, "/public/agent/oauth/token", { grant_type: "refresh_token", refresh_token: t1.refresh_token, client_id: client.client_id })).json;
  assert.ok(t2.access_token && t2.refresh_token && t2.refresh_token !== t1.refresh_token);
  const p = await resolvePrincipal(e.DB, "Bearer " + t2.access_token, new Date().toISOString());
  assert.ok(p);
  assert.equal(await resolvePrincipal(e.DB, "Bearer " + t1.access_token, new Date().toISOString()), null);
  e.DB.raw.prepare("INSERT INTO event_subscriptions(id, workspace_id, credential_id, feed_id, name, params_json, url_enc, url_hash, url_host, secret_enc, created_at, expires_at) VALUES('sub_x',?,?,'ef','n','{}','x','h','h','y','2026-12-09T00:00:00.000Z','2099-01-01T00:00:00.000Z')").run(p.workspaceId, p.credentialId);
  // Past the short grace for a retried refresh.
  e.DB.raw.prepare("UPDATE event_credentials SET rotated_at='2000-01-01T00:00:00.000Z'").run();
  const reuse = await form(e, "/public/agent/oauth/token", { grant_type: "refresh_token", refresh_token: t1.refresh_token, client_id: client.client_id });
  assert.equal(reuse.json.error, "invalid_grant");
  assert.equal(await resolvePrincipal(e.DB, "Bearer " + t2.access_token, new Date().toISOString()), null);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM event_subscriptions").get().n, 0);
});

test("revoke ends a connection", async () => {
  const e = env();
  const { client, code } = await flow(e);
  const t = (await exchange(e, client, code)).json;
  assert.equal((await form(e, "/public/agent/oauth/revoke", { token: t.refresh_token, client_id: client.client_id })).status, 200);
  assert.equal(await resolvePrincipal(e.DB, "Bearer " + t.access_token, new Date().toISOString()), null);
});

test("events/subscribe with no token is HTTP 401 pointing to the resource metadata; tools need none", async () => {
  const e = env();
  const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} };
  const rpc = (method, params) => call(e, "POST", "/public/agent/mcp", { body: { jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: meta } }, headers: { "mcp-protocol-version": "2026-07-28", "mcp-method": method } });
  const r = await rpc("events/subscribe", { name: "w3gent.x.example.a", arguments: {}, delivery: { mode: "webhook", url: "https://h.example/", secret: "whsec_" + "A".repeat(32) } });
  assert.equal(r.status, 401);
  assert.equal(r.headers.get("www-authenticate"), `Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource", scope="events"`);
  assert.equal(r.json.error.code, -32024);
  assert.equal((await rpc("tools/list", {})).status, 200);
  void KEY;
});

test("review M-1: a refresh retried within a minute (its answer was lost) gets a new pair, not a revoked connection", async () => {
  const e = env();
  const { client, code } = await flow(e);
  const t1 = (await exchange(e, client, code)).json;
  const refresh = (token) => form(e, "/public/agent/oauth/token", { grant_type: "refresh_token", refresh_token: token, client_id: client.client_id });
  await refresh(t1.refresh_token); // its answer never arrived
  const retry = (await refresh(t1.refresh_token)).json;
  assert.ok(retry.access_token, JSON.stringify(retry));
  assert.ok(await resolvePrincipal(e.DB, "Bearer " + retry.access_token, new Date().toISOString()));
  assert.ok((await refresh(retry.refresh_token)).json.access_token);
});

test("review M-2: one code redeemed by two requests at once gives exactly one connection", async () => {
  const e = env();
  const { client, code } = await flow(e);
  // Every read waits a moment, so the two requests interleave the way two Workers can.
  const slow = { ...e.DB, batch: (...a) => e.DB.batch(...a), prepare: (sql) => {
    const st = e.DB.prepare(sql);
    const wrap = (b) => ({ bind: (...v) => wrap(b.bind(...v)), first: async () => { const row = await b.first(); await new Promise((r) => setTimeout(r, 15)); return row; }, run: () => b.run(), all: () => b.all() });
    return wrap(st);
  } };
  const req = () => new Request("https://w.test/t", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: client.client_id, code_verifier: VERIFIER }).toString() });
  const both = await Promise.all([token(slow, req(), new Date().toISOString()), token(slow, req(), new Date().toISOString())]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 400]);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM event_credentials WHERE kind='oauth'").get().n, 1);
});
