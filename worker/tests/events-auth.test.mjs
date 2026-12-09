// W3GENT Events: API keys (shown once, hashed), the principal they give, and revoking them.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";
import { resolvePrincipal, revokeCredential } from "../src/events-auth.js";

const NOW = () => new Date().toISOString();
const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });
async function ready(e, secret = S1) {
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret });
}
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

test("a new key is shown once, stored only as its SHA-256, and resolves to its workspace", async () => {
  const e = env();
  await ready(e);
  const r = await call(e, "POST", "/events/keys", { body: { name: "my bot" } });
  assert.equal(r.status, 200);
  assert.match(r.json.key, /^w3k_[A-Za-z0-9_-]{43}$/);
  const row = await e.DB.prepare("SELECT * FROM event_credentials WHERE id=?").bind(r.json.id).first();
  assert.equal(row.token_hash, await sha(r.json.key));
  assert.ok(!JSON.stringify(row).includes(r.json.key));
  const p = await resolvePrincipal(e.DB, "Bearer " + r.json.key, NOW());
  const ws = (await call(e, "GET", "/workspace/state")).json.workspace.id;
  assert.deepEqual(p, { workspaceId: ws, credentialId: r.json.id, kind: "key" });
  assert.equal(await resolvePrincipal(e.DB, "Bearer w3k_" + "x".repeat(43), NOW()), null);
  assert.equal(await resolvePrincipal(e.DB, null, NOW()), null);
  assert.equal(await resolvePrincipal(e.DB, "Basic abc", NOW()), null);
});

test("a key's name is required and short; a sixth key is refused", async () => {
  const e = env();
  await ready(e);
  assert.equal((await call(e, "POST", "/events/keys", { body: { name: "" } })).status, 400);
  assert.equal((await call(e, "POST", "/events/keys", { body: { name: "x".repeat(61) } })).status, 400);
  for (let i = 0; i < 5; i++) assert.equal((await call(e, "POST", "/events/keys", { body: { name: "k" + i } })).status, 200);
  const sixth = await call(e, "POST", "/events/keys", { body: { name: "k5" } });
  assert.deepEqual([sixth.status, sixth.json.reason], [409, "key_limit"]);
});

test("the list shows keys and counts, never a hash or a secret; another workspace can't delete them", async () => {
  const e = env();
  await ready(e);
  await ready(e, S2);
  const { id } = (await call(e, "POST", "/events/keys", { body: { name: "bot" } })).json;
  const list = await call(e, "GET", "/events/credentials");
  assert.equal(list.json.keys.length, 1);
  assert.deepEqual(Object.keys(list.json.keys[0]).sort(), ["created_at", "id", "last_used_day", "name", "subscriptions"]);
  assert.deepEqual(list.json.apps, []);
  assert.deepEqual(list.json.subscriptions, []);
  assert.doesNotMatch(list.text, /hash|_enc|w3k_/);
  assert.equal((await call(e, "DELETE", `/events/credentials/${id}`, { secret: S2 })).status, 404);
  assert.equal((await call(e, "DELETE", `/events/credentials/${id}`)).status, 200);
  assert.equal((await call(e, "GET", "/events/credentials")).json.keys.length, 0);
});

test("revoking a key ends its own subscriptions and queued deliveries, not another key's", async () => {
  const e = env();
  await ready(e);
  const a = (await call(e, "POST", "/events/keys", { body: { name: "a" } })).json;
  const b = (await call(e, "POST", "/events/keys", { body: { name: "b" } })).json;
  const ws = (await resolvePrincipal(e.DB, "Bearer " + a.key, NOW())).workspaceId;
  const sub = (id, cred) =>
    e.DB.raw.prepare("INSERT INTO event_subscriptions(id, workspace_id, credential_id, feed_id, name, params_json, url_enc, url_hash, url_host, secret_enc, created_at, expires_at) VALUES(?,?,?, 'ef_1','n','{}','x',?,'h','y',?,?)").run(id, ws, cred, id, NOW(), "2099-01-01T00:00:00.000Z");
  sub("sub_a", a.id);
  sub("sub_b", b.id);
  e.DB.raw.prepare("INSERT INTO webhook_deliveries(subscription_id, feed_id, seq, event_created_at) VALUES('sub_a','ef_1',1,?)").run(NOW());
  assert.equal((await call(e, "GET", "/events/credentials")).json.keys.find((k) => k.id === a.id).subscriptions, 1);
  assert.equal(await revokeCredential(e.DB, ws, a.id, NOW()), true);
  assert.equal(await resolvePrincipal(e.DB, "Bearer " + a.key, NOW()), null);
  assert.ok(await resolvePrincipal(e.DB, "Bearer " + b.key, NOW()));
  const ids = e.DB.raw.prepare("SELECT id FROM event_subscriptions").all().map((r) => r.id);
  assert.deepEqual(ids, ["sub_b"]);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM webhook_deliveries").get().n, 0);
});

test("forgetting the workspace deletes its keys and subscriptions", async () => {
  const e = env();
  await ready(e);
  const a = (await call(e, "POST", "/events/keys", { body: { name: "a" } })).json;
  const ws = (await resolvePrincipal(e.DB, "Bearer " + a.key, NOW())).workspaceId;
  e.DB.raw.prepare("INSERT INTO event_subscriptions(id, workspace_id, credential_id, feed_id, name, params_json, url_enc, url_hash, url_host, secret_enc, created_at, expires_at) VALUES('sub_a',?,?,'ef_1','n','{}','x','h','h','y',?,?)").run(ws, a.id, NOW(), "2099-01-01T00:00:00.000Z");
  assert.equal((await call(e, "POST", "/workspace/forget")).status, 200);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM event_credentials").get().n, 0);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM event_subscriptions").get().n, 0);
});

test("a key used on /mcp is the caller's principal (subscribe gets past Forbidden)", async () => {
  const e = env({ EVENTS_CURSOR_KEY: "k-0123456789abcdef" });
  await ready(e);
  const { key } = (await call(e, "POST", "/events/keys", { body: { name: "a" } })).json;
  const body = { jsonrpc: "2.0", id: 1, method: "events/subscribe", params: { name: "w3gent.x.example.a", arguments: {}, delivery: { mode: "webhook", url: "https://h.example/x", secret: "whsec_" + "A".repeat(32) }, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} } } };
  const res = await callWorker(worker, e, "POST", "/public/agent/mcp", { auth: undefined, body, headers: { "x-demo-auth": "test-backend-key-0123456789", authorization: "Bearer " + key, "mcp-protocol-version": "2026-07-28", "mcp-method": "events/subscribe" } });
  assert.notEqual(res.json.error?.code, -32024);
});

test("review M-8: the Bearer scheme is case-insensitive (RFC 7235)", async () => {
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const { key } = (await callWorker(worker, e, "POST", "/events/keys", { secret: S1, body: { name: "bot" } })).json;
  for (const scheme of ["bearer", "BEARER", "Bearer"]) assert.ok(await resolvePrincipal(e.DB, `${scheme} ${key}`, new Date().toISOString()), scheme);
});

test("review M-4: browsers may send Authorization to /mcp and read WWW-Authenticate", async () => {
  const { CORS } = await import("../src/rpc.js");
  assert.match(CORS["access-control-allow-headers"], /\bauthorization\b/);
  assert.match(CORS["access-control-expose-headers"] ?? "", /\bwww-authenticate\b/);
});
