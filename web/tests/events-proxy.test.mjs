// W3GENT Events on the site: /mcp and the OAuth endpoints forward the caller's Authorization (and
// only there), the 401's WWW-Authenticate comes back, OAuth form bodies pass through, and the
// developer-access routes are the workspace's own, same-origin only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { proxyAgent } from "../src/server/agent-proxy.js";
import { proxyApi, WORKSPACE_COOKIE } from "../src/server/backend.js";

const env = { BACKEND_URL: "https://api.example", BACKEND_AUTH: "k" };
const forward = async (what, init = {}, upstream = () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } })) => {
  let sent;
  const r = await proxyAgent(new Request("https://w3gent.vercel.app/x", init), what, { env, fetchImpl: async (u, i) => ((sent = { url: String(u), init: i }), upstream()) });
  return { r, sent, text: await r.text() };
};

test("Authorization travels to /mcp and the OAuth endpoints, never to /a2a or the check", async () => {
  const h = { authorization: "Bearer w3k_abc", "content-type": "application/json" };
  assert.equal((await forward("mcp", { method: "POST", headers: h, body: "{}" })).sent.init.headers.authorization, "Bearer w3k_abc");
  assert.equal((await forward("oauth/revoke", { method: "POST", headers: h, body: "{}" })).sent.init.headers.authorization, "Bearer w3k_abc");
  assert.equal((await forward("a2a", { method: "POST", headers: h, body: "{}" })).sent.init.headers.authorization, undefined);
  assert.equal((await forward("check", { headers: h })).sent.init.headers.authorization, undefined);
});

test("a 401 keeps its WWW-Authenticate; cookies still never travel", async () => {
  const www = 'Bearer resource_metadata="https://w3gent.vercel.app/.well-known/oauth-protected-resource", scope="events"';
  const { r, sent } = await forward("mcp", { method: "POST", headers: { cookie: "w3g_ws=s" }, body: "{}" }, () => new Response("{}", { status: 401, headers: { "www-authenticate": www } }));
  assert.equal(r.status, 401);
  assert.equal(r.headers.get("www-authenticate"), www);
  assert.equal(sent.init.headers.cookie, undefined);
});

test("the token endpoint passes a form body through with its content type", async () => {
  const body = "grant_type=authorization_code&code=abc";
  const { sent } = await forward("oauth/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body });
  assert.equal(sent.url, "https://api.example/public/agent/oauth/token");
  assert.equal(sent.init.body, body);
  assert.equal(sent.init.headers["content-type"], "application/x-www-form-urlencoded");
});

test("the metadata and OAuth routes exist and forward to the Worker", () => {
  const files = {
    "src/app/.well-known/oauth-protected-resource/route.ts": "oauth-meta/resource",
    "src/app/.well-known/oauth-authorization-server/route.ts": "oauth-meta/server",
    "src/app/oauth/register/route.ts": "oauth/register",
    "src/app/oauth/token/route.ts": "oauth/token",
    "src/app/oauth/revoke/route.ts": "oauth/revoke",
  };
  for (const [file, what] of Object.entries(files)) {
    const url = new URL("../" + file, import.meta.url);
    assert.ok(existsSync(url), file);
    assert.match(readFileSync(url, "utf8"), new RegExp(`proxyAgent\\(req, "${what.replace("/", "\\/")}"\\)`), file);
  }
  assert.ok(existsSync(new URL("../src/app/oauth/authorize/page.tsx", import.meta.url)));
});

const ORIGIN = "https://w3gent.example";
const cookie = { cookie: `${WORKSPACE_COOKIE}=${"Q".repeat(43)}`, origin: ORIGIN };
const api = async (method, path, headers = cookie, body) => {
  let sent;
  const r = await proxyApi(new Request(ORIGIN + "/api/" + path + (path.includes("?") ? "" : ""), { method, headers, body }), path.split("?")[0], { env: { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "x" }, fetchImpl: async (u, i) => ((sent = { url: String(u), init: i }), new Response("{}")) });
  return { status: r.status, sent };
};

test("developer access routes are allowlisted, need the workspace, and writes are same-origin", async () => {
  assert.equal((await api("GET", "events/credentials")).status, 200);
  assert.equal((await api("POST", "events/keys", cookie, "{}")).status, 200);
  assert.equal((await api("DELETE", "events/credentials/key_0123456789ab")).status, 200);
  assert.equal((await api("DELETE", "events/credentials/oac_0123456789ab")).status, 200);
  assert.equal((await api("DELETE", "events/subscriptions/sub_0123456789ab")).status, 200);
  assert.equal((await api("GET", "events/oauth/client")).status, 200);
  assert.equal((await api("POST", "events/oauth/approve", cookie, "{}")).status, 200);
  assert.equal((await api("POST", "events/oauth/approve", { ...cookie, origin: "https://evil.example" }, "{}")).status, 403);
  assert.equal((await api("GET", "events/credentials", { origin: ORIGIN })).status, 401);
  assert.equal((await api("DELETE", "events/credentials/../../x")).status, 404);
});

test("review M-4: the site passes the Worker's expose-headers through, so browsers can read WWW-Authenticate", async () => {
  const { r } = await forward("mcp", { method: "POST", body: "{}" }, () => new Response("{}", { status: 401, headers: { "access-control-expose-headers": "www-authenticate", "www-authenticate": "Bearer x" } }));
  assert.equal(r.headers.get("access-control-expose-headers"), "www-authenticate");
});
