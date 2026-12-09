// O2 Task 7: the owner-only ops console (a separate Worker, w3gent-ops) behind Cloudflare Access.
import { test, afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import ops from "../src/ops.js";
import { resetAccessCache } from "../src/ops-access.js";
import { env } from "./helpers.mjs";

const TEAM = "w3gent.cloudflareaccess.com";
const AUD = "aud-tag-0123456789";
const OPS = "https://w3gent-ops.example.workers.dev";
const realFetch = globalThis.fetch;
let keys;
const b64u = (buf) => Buffer.from(buf).toString("base64url");

beforeEach(async () => {
  resetAccessCache();
  if (!keys) {
    const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
    const other = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
    const jwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
    keys = { kp, other, jwk: { kid: "k1", kty: "RSA", alg: "RS256", n: jwk.n, e: jwk.e } };
  }
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

function web(state = {}) {
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u === `https://${TEAM}/cdn-cgi/access/certs`) {
      state.certs = (state.certs || 0) + 1;
      return new Response(JSON.stringify({ keys: [keys.jwk] }), { status: 200 });
    }
    if (u === "https://api.cloudflare.com/client/v4/graphql") {
      state.graphql = JSON.parse(init.body);
      return new Response(JSON.stringify({ data: { viewer: { accounts: [{ d1AnalyticsAdaptiveGroups: [{ sum: { rowsWritten: 41234 } }, { sum: { rowsWritten: 766 } }] }] } } }), { status: 200 });
    }
    return new Response("no", { status: 404 });
  };
  return state;
}
async function jwt(claims = {}, { key = keys.kp.privateKey, kid = "k1" } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64u(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
  const payload = b64u(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, exp: now + 600, iat: now, email: "owner@example.com", ...claims }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(header + "." + payload));
  return header + "." + payload + "." + b64u(sig);
}
const opsEnv = (over = {}) => env({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ...over });
async function get(e, path = "/", token) {
  const r = await ops.fetch(new Request(OPS + path, { headers: token ? { "cf-access-jwt-assertion": token } : {} }), e);
  return { status: r.status, text: await r.text(), headers: r.headers };
}
async function post(e, path, form, token, origin = OPS) {
  const r = await ops.fetch(new Request(OPS + path, { method: "POST", headers: { "cf-access-jwt-assertion": token, origin, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form).toString(), redirect: "manual" }), e);
  return { status: r.status, text: await r.text(), headers: r.headers };
}

test("with no Access settings every route is 403 ops_not_configured", async () => {
  web();
  const e = env();
  for (const path of ["/", "/actions/hide-listing"]) {
    const r = await get(e, path, await jwt());
    assert.equal(r.status, 403);
    assert.match(r.text, /ops_not_configured/);
  }
});

test("a missing, expired, wrong-audience, wrong-issuer or wrongly signed token is 403 access_required", async () => {
  web();
  const e = opsEnv();
  const bad = [null, "garbage", await jwt({ exp: Math.floor(Date.now() / 1000) - 5 }), await jwt({ aud: ["someone-else"] }), await jwt({ iss: "https://evil.cloudflareaccess.com" }), await jwt({}, { key: keys.other.privateKey }), await jwt({}, { kid: "unknown" })];
  for (const token of bad) {
    const r = await get(e, "/", token);
    assert.equal(r.status, 403, String(token).slice(0, 20));
    assert.match(r.text, /access_required/);
  }
});

test("a valid token shows growth, system health and abuse", async () => {
  const s = web();
  const e = opsEnv();
  const today = new Date().toISOString().slice(0, 10);
  e.DB.raw.prepare("INSERT INTO product_stats(day, metric, value) VALUES(?,?,?)").run(today, "workspaces_new", 7);
  e.DB.raw.prepare("INSERT INTO product_samples(day, metric, value) VALUES(?,?,?),(?,?,?),(?,?,?)").run(today, "first_number_ms", 1000, today, "first_number_ms", 3000, today, "first_number_ms", 9000);
  e.DB.raw.prepare("INSERT INTO ops_state(key, value) VALUES('watch_run', ?)").run(JSON.stringify({ at: new Date().toISOString(), checked: 4, events: 1, pushed: 1 }));
  e.DB.raw.prepare("INSERT INTO rate_limits(bucket, key, count, day) VALUES(?,?,?,?)").run("ipwatchable:" + today, "f".repeat(64), 301, today);
  e.DB.raw.prepare("INSERT INTO rate_limits(bucket, key, count, day) VALUES(?,?,?,?)").run("wdraft:" + today, "ws_under", 3, today);
  const r = await get(e, "/", await jwt());
  assert.equal(r.status, 200, r.text);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal(r.headers.get("x-robots-tag"), "noindex");
  assert.match(r.headers.get("content-security-policy"), /default-src 'none'/);
  for (const words of ["Growth", "workspaces_new", "System health", "Every-minute pass", "Push queue", "Abuse", "ipwatchable", "ffffffffffff", "No hook reports were dropped", "Set CF_ANALYTICS_TOKEN to see D1 writes"]) assert.ok(r.text.includes(words), words);
  assert.match(r.text, /first_number_ms[^<]*<\/td><td>3000/);
  assert.ok(!r.text.includes("f".repeat(13)), "keys are cut to 12 chars");
  assert.ok(!r.text.includes("ws_under"), "rows under their limit aren't abuse");
  assert.equal(s.certs, 1);
  await get(e, "/", await jwt());
  assert.equal(s.certs, 1, "the team's keys are cached");
});

test("a POST from another origin is refused", async () => {
  web();
  const e = opsEnv();
  const r = await post(e, "/actions/pause-hook", { base: "https://a.example" }, await jwt(), "https://evil.example");
  assert.equal(r.status, 403);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM hook_pauses").get().n, 0);
});

test("hide a listing, pause a hook, revoke a dashboard and revoke a share each act and are recorded with the Access email", async () => {
  web();
  const e = opsEnv();
  const t = await jwt();
  const OLD = "2026-11-01T00:00:00.000Z";
  e.DB.raw.prepare("INSERT INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?)").run("lst_0123456789ab", "https://a.example", "n", "https://a.example/n", "https://a.example", "A", "", "ws_1", "listed", OLD, OLD, "[]", OLD);
  e.DB.raw.prepare("INSERT INTO workspaces(id, secret_hash, created_at, last_seen) VALUES(?,?,?,?)").run("ws_1", "x".repeat(64), OLD, OLD);
  e.DB.raw.prepare("INSERT INTO sites(id, workspace_id, network_url, origin, network_name, source, status, manifest_hash, network_hash, snapshot, fetched_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").run("site_0123456789ab", "ws_1", "https://b.example/n", "https://b.example", "n", "url", "declared", "a", "b", "{}", OLD);
  e.DB.raw.prepare("INSERT INTO dashboard_tokens(id, workspace_id, site_id, token_hash, created_at) VALUES(?,?,?,?,?)").run("dsh_1", "ws_1", "site_0123456789ab", "h".repeat(64), OLD);
  e.DB.raw
    .prepare("INSERT INTO shares(id, token, workspace_id, capability_id, site_id, site_base, network_url, origin, provider_name, action_name, description, effect, input_schema, bridge_url, embed_origins, args, status, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run("shr_0123456789ab", "T".repeat(43), "ws_1", "cap", "site_0123456789ab", "https://b.example", "https://b.example/n", "https://b.example", "B", "act", "", "read", "{}", "https://b.example/bridge", "[]", "{}", "active", OLD);
  const acts = [
    ["/actions/hide-listing", { listingId: "lst_0123456789ab" }],
    ["/actions/pause-hook", { base: "https://a.example" }],
    ["/actions/revoke-dashboard", { origin: "https://b.example" }],
    ["/actions/revoke-share", { shareId: "shr_0123456789ab" }],
  ];
  for (const [path, form] of acts) {
    const r = await post(e, path, form, t);
    assert.equal(r.status, 303, path + " " + r.text);
    assert.match(r.headers.get("location"), /^\/\?done=/);
  }
  const l = e.DB.raw.prepare("SELECT status, ops_hidden_at FROM listings").get();
  assert.equal(l.status, "hidden");
  assert.ok(l.ops_hidden_at);
  assert.equal(e.DB.raw.prepare("SELECT base FROM hook_pauses").get().base, "https://a.example");
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM dashboard_tokens").get().n, 0);
  assert.equal(e.DB.raw.prepare("SELECT status FROM shares").get().status, "revoked");
  const recorded = e.DB.raw.prepare("SELECT actor, action, target FROM ops_actions ORDER BY rowid").all().map((x) => ({ ...x }));
  assert.deepEqual(recorded, [
    { actor: "owner@example.com", action: "hide_listing", target: "lst_0123456789ab" },
    { actor: "owner@example.com", action: "pause_hook", target: "https://a.example" },
    { actor: "owner@example.com", action: "revoke_dashboard", target: "https://b.example" },
    { actor: "owner@example.com", action: "revoke_share", target: "shr_0123456789ab" },
  ]);
  const bad = await post(e, "/actions/pause-hook", { base: "javascript:alert(1)" }, t);
  assert.equal(bad.status, 400);
  assert.match((await get(e, "/", t)).text, /Recent actions/);
});

test("no view contains a share token, push endpoint, workspace secret hash, share args or attempt summaries", async () => {
  web();
  const e = opsEnv();
  const OLD = "2026-11-01T00:00:00.000Z";
  e.DB.raw.prepare("INSERT INTO workspaces(id, secret_hash, created_at, last_seen) VALUES(?,?,?,?)").run("ws_1", "S".repeat(64), OLD, OLD);
  e.DB.raw
    .prepare("INSERT INTO shares(id, token, workspace_id, capability_id, site_id, site_base, network_url, origin, provider_name, action_name, description, effect, input_schema, bridge_url, embed_origins, args, status, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run("shr_0123456789ab", "T".repeat(43), "ws_1", "cap", "s", "https://b.example", "https://b.example/n", "https://b.example", "B", "act", "", "read", "{}", "https://b.example/bridge", "[]", JSON.stringify({ note: "ARGSECRET" }), "active", OLD);
  e.DB.raw.prepare("INSERT INTO push_subscriptions(id, workspace_id, endpoint_hash, endpoint_enc, keys_enc, created_at) VALUES(?,?,?,?,?,?)").run("psb_1", "ws_1", "E".repeat(64), "ENDPOINTSEALED", "KEYSSEALED", OLD);
  e.DB.raw.prepare("INSERT INTO action_attempts(id, workspace_id, origin, action_name, status, summary, created_at) VALUES(?,?,?,?,?,?,?)").run("att_1", "ws_1", "https://b.example", "act", "confirmed", "SUMMARYSECRET", OLD);
  const html = (await get(e, "/", await jwt())).text;
  for (const secret of ["T".repeat(20), "S".repeat(20), "E".repeat(20), "ENDPOINTSEALED", "KEYSSEALED", "ARGSECRET", "SUMMARYSECRET"]) assert.ok(!html.includes(secret), secret);
});

test("D1 writes say how to enable them without CF_ANALYTICS_TOKEN, and show rows written against 100,000 with it", async () => {
  const s = web();
  const without = (await get(opsEnv(), "/", await jwt())).text;
  assert.match(without, /Set CF_ANALYTICS_TOKEN to see D1 writes/);
  const html = (await get(opsEnv({ CF_ANALYTICS_TOKEN: "cf-token", CF_ACCOUNT_ID: "acct123" }), "/", await jwt())).text;
  assert.match(html, /42,000 of 100,000 rows written today/);
  assert.equal(s.graphql.variables.accountTag, "acct123");
  assert.ok(!html.includes("cf-token"));
});

test("the abuse view lists sites whose hook reports were dropped", async () => {
  web();
  const e = opsEnv();
  e.DB.raw.prepare("INSERT INTO hook_drops(base, day) VALUES(?,?)").run("https://busy.example", new Date().toISOString().slice(0, 10));
  const r = await get(e, "/", await jwt());
  assert.match(r.text, /Dropped hook reports[\s\S]*https:\/\/busy\.example/);
});

test("system health counts W3GENT Events, and never shows a webhook address, secret or token", async () => {
  web();
  const e = opsEnv();
  const now = new Date().toISOString();
  const r0 = e.DB.raw;
  r0.prepare("INSERT INTO event_feeds(id, listing_id, origin, provider_name, description, action_name, feed_url, item_key, safe_fields_json, min_poll, listen_until, due_at, synced_at, created_at) VALUES('ef_1','l','https://a.example','A','d','x','https://a.example/f','id','[]',60,?,?,?,?)").run(new Date(Date.now() + 600000).toISOString(), now, now, now);
  r0.prepare("INSERT INTO feed_events(feed_id, seq, event_id, kind, item_key, data_json, created_at) VALUES('ef_1',1,'fev_1','item.added','A','{}',?)").run(now);
  r0.prepare("INSERT INTO event_credentials(id, workspace_id, kind, name, token_hash, created_at) VALUES('key_1','ws','key','k','tokenhashsecret',?)").run(now);
  r0.prepare("INSERT INTO event_subscriptions(id, workspace_id, credential_id, feed_id, name, params_json, url_enc, url_hash, url_host, secret_enc, created_at, expires_at, last_result) VALUES('sub_1','ws','key_1','ef_1','n','{}','sealedurl','h','hook.example','sealedsecret',?, '2099-01-01T00:00:00.000Z','500')").run(now);
  r0.prepare("INSERT INTO webhook_deliveries(subscription_id, feed_id, seq, event_created_at, attempts) VALUES('sub_1','ef_1',1,?,2)").run(now);
  const r = await get(e, "/", await jwt());
  assert.match(r.text, /Events<\/td><td>1 feeds listened to · 1 events today · 1 webhooks · 1 deliveries waiting \(1 retrying\) · 1 keys · 0 apps/);
  for (const secret of ["sealedurl", "sealedsecret", "tokenhashsecret", "hook.example"]) assert.ok(!r.text.includes(secret), secret);
});
