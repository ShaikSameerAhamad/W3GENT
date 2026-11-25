import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyApi, WORKSPACE_COOKIE } from "../src/server/backend.js";

const ORIGIN = "https://w3gent.example";
const ENV = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "backend-secret-value" };
const SECRET = "Q".repeat(43);

function fakeFetch(reply = { ok: true }) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(reply), { status: 200, headers: { "content-type": "application/json" } });
  };
  return { calls, impl };
}

function req(method, path, { headers = {}, body } = {}) {
  return new Request(ORIGIN + "/api/" + path, { method, headers, body });
}

test("unknown routes are 404 and never forwarded", async () => {
  const f = fakeFetch();
  for (const [method, path] of [["GET", "admin"], ["GET", "../llm"], ["POST", "workspace/state"]]) {
    const r = await proxyApi(req(method, path, { headers: { origin: ORIGIN } }), path, { env: ENV, fetchImpl: f.impl });
    assert.equal(r.status, 404, method + " " + path);
  }
  assert.equal(f.calls.length, 0);
});

test("POST requires same origin", async () => {
  const f = fakeFetch();
  const r = await proxyApi(req("POST", "workspace/ensure", { headers: { origin: "https://evil.example" } }), "workspace/ensure", { env: ENV, fetchImpl: f.impl });
  assert.equal(r.status, 403);
  assert.equal(f.calls.length, 0);
});

test("ensure without a cookie sets one and writes nothing", async () => {
  const f = fakeFetch();
  const r = await proxyApi(req("POST", "workspace/ensure", { headers: { origin: ORIGIN } }), "workspace/ensure", { env: ENV, fetchImpl: f.impl });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, pending: true });
  assert.equal(f.calls.length, 0, "no backend write until the browser proves it keeps the cookie");
  const cookie = r.headers.get("set-cookie");
  assert.match(cookie, new RegExp("^" + WORKSPACE_COOKIE + "=[A-Za-z0-9_-]{43};"));
  for (const part of ["HttpOnly", "Secure", "SameSite=Lax"]) assert.ok(cookie.includes(part), part);
});

test("ensure with a cookie creates the workspace and forwards the client IP", async () => {
  const f = fakeFetch({ ok: true, workspaceId: "ws_0123456789abcdef", created: true });
  const headers = { origin: ORIGIN, cookie: `${WORKSPACE_COOKIE}=${SECRET}`, "x-forwarded-for": "203.0.113.5, 10.0.0.1" };
  const r = await proxyApi(req("POST", "workspace/ensure", { headers }), "workspace/ensure", { env: ENV, fetchImpl: f.impl });
  assert.equal(r.status, 200);
  assert.equal(f.calls[0].init.headers["x-workspace-secret"], SECRET);
  assert.equal(f.calls[0].init.headers["x-client-ip"], "203.0.113.5");
});

test("a hanging backend becomes backend_unavailable", { timeout: 3000 }, async () => {
  const r = await proxyApi(req("GET", "workspace/state", { headers: { cookie: `${WORKSPACE_COOKIE}=${SECRET}` } }), "workspace/state", { env: ENV, fetchImpl: (url, init) => new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("timeout", "TimeoutError")))), timeoutMs: 50 });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).reason, "backend_unavailable");
});

test("state without cookie is 401", async () => {
  const f = fakeFetch();
  const r = await proxyApi(req("GET", "workspace/state"), "workspace/state", { env: ENV, fetchImpl: f.impl });
  assert.equal(r.status, 401);
  assert.equal((await r.json()).reason, "workspace_cookie_missing");
  assert.equal(f.calls.length, 0);
});

test("client-sent backend headers are stripped", async () => {
  const f = fakeFetch();
  const headers = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, "x-demo-auth": "evil", "x-workspace-secret": "evil" };
  await proxyApi(req("GET", "workspace/state", { headers }), "workspace/state", { env: ENV, fetchImpl: f.impl });
  const sent = f.calls[0].init.headers;
  assert.equal(sent["x-demo-auth"], ENV.BACKEND_AUTH);
  assert.equal(sent["x-workspace-secret"], SECRET);
  assert.ok(!JSON.stringify(sent).includes("evil"));
});

test("body over 256 KB is 413", async () => {
  const f = fakeFetch();
  const body = JSON.stringify({ x: "y".repeat(262145) });
  const r = await proxyApi(req("POST", "workspace/ensure", { headers: { origin: ORIGIN, "content-type": "application/json" }, body }), "workspace/ensure", { env: ENV, fetchImpl: f.impl });
  assert.equal(r.status, 413);
  assert.equal(f.calls.length, 0);
});

test("backend unset is 503 with reason \"backend_unavailable\"", async () => {
  const r = await proxyApi(req("GET", "workspace/state", { headers: { cookie: `${WORKSPACE_COOKIE}=${SECRET}` } }), "workspace/state", { env: {}, fetchImpl: fakeFetch().impl });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).reason, "backend_unavailable");
});

test("responses are no-store", async () => {
  const r = await proxyApi(req("GET", "workspace/state", { headers: { cookie: `${WORKSPACE_COOKIE}=${SECRET}` } }), "workspace/state", { env: ENV, fetchImpl: fakeFetch().impl });
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("forget clears the cookie", async () => {
  const f = fakeFetch({ ok: true });
  const r = await proxyApi(req("POST", "workspace/forget", { headers: { origin: ORIGIN, cookie: `${WORKSPACE_COOKIE}=${SECRET}` } }), "workspace/forget", { env: ENV, fetchImpl: f.impl });
  assert.equal(r.status, 200);
  assert.equal(f.calls[0].url, "https://backend.test/workspace/forget");
  assert.match(r.headers.get("set-cookie"), /^w3g_ws=; .*Max-Age=0/);
});

test("site ids must match the pattern", async () => {
  const f = fakeFetch({ ok: true });
  const cookie = { cookie: `${WORKSPACE_COOKIE}=${SECRET}` };
  const ok = await proxyApi(req("GET", "sites/site_0123456789ab", { headers: cookie }), "sites/site_0123456789ab", { env: ENV, fetchImpl: f.impl });
  assert.equal(ok.status, 200);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, "https://backend.test/sites/site_0123456789ab");
  for (const [method, path] of [["GET", "sites/../workspace/state"], ["GET", "sites/site_XYZ"], ["DELETE", "sites"], ["POST", "sites/site_0123456789ab"]]) {
    const r = await proxyApi(req(method, path, { headers: { ...cookie, origin: ORIGIN } }), path, { env: ENV, fetchImpl: f.impl });
    assert.equal(r.status, 404, method + " " + path);
  }
  assert.equal(f.calls.length, 1);
});

test("site, test and connection routes are forwarded", async () => {
  const f = fakeFetch({ ok: true });
  const headers = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, origin: ORIGIN, "content-type": "application/json" };
  for (const [method, path] of [["GET", "sites"], ["POST", "sites"], ["DELETE", "sites/site_0123456789ab"], ["POST", "sites/site_0123456789ab/tests"], ["GET", "connections"], ["POST", "connections"], ["DELETE", "connections/conn_0123456789ab"]]) {
    const body = method === "POST" ? "{}" : undefined;
    const r = await proxyApi(req(method, path, { headers, body }), path, { env: ENV, fetchImpl: f.impl });
    assert.equal(r.status, 200, method + " " + path);
  }
  assert.equal(f.calls.length, 7);
});

test("verification routes are forwarded, and only for a well-formed site id", async () => {
  const f = fakeFetch({ ok: true });
  const headers = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, origin: ORIGIN, "content-type": "application/json" };
  for (const path of ["sites/site_0123456789ab/verify", "sites/site_0123456789ab/verify/check"]) {
    const r = await proxyApi(req("POST", path, { headers, body: "{}" }), path, { env: ENV, fetchImpl: f.impl });
    assert.equal(r.status, 200, path);
  }
  for (const [method, path] of [["GET", "sites/site_0123456789ab/verify"], ["POST", "sites/site_XYZ/verify"], ["POST", "sites/site_0123456789ab/verify/other"]]) {
    const r = await proxyApi(req(method, path, { headers, body: method === "POST" ? "{}" : undefined }), path, { env: ENV, fetchImpl: f.impl });
    assert.equal(r.status, 404, method + " " + path);
  }
  assert.equal(f.calls.length, 2);
});

test("directory needs no cookie and sends no workspace secret", async () => {
  const f = fakeFetch({ ok: true, entries: [] });
  const r = await proxyApi(req("GET", "directory"), "directory", { env: ENV, fetchImpl: f.impl });
  assert.equal(r.status, 200);
  assert.equal(f.calls[0].init.headers["x-workspace-secret"], undefined);
  assert.equal(f.calls[0].init.headers["x-demo-auth"], ENV.BACKEND_AUTH);
});

test("report sharing needs the workspace; reading a report needs no cookie and sends no secret", async () => {
  const f = fakeFetch({ ok: true });
  const headers = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, origin: ORIGIN, "content-type": "application/json" };
  for (const method of ["POST", "DELETE"]) {
    const path = "tests/test_0123456789ab/share";
    const r = await proxyApi(req(method, path, { headers, body: method === "POST" ? "{}" : undefined }), path, { env: ENV, fetchImpl: f.impl });
    assert.equal(r.status, 200, method);
    assert.equal(f.calls.at(-1).init.headers["x-workspace-secret"], SECRET);
  }
  const token = "A".repeat(42) + "_";
  const pub = await proxyApi(req("GET", "reports/" + token), "reports/" + token, { env: ENV, fetchImpl: f.impl });
  assert.equal(pub.status, 200);
  assert.equal(f.calls.at(-1).init.headers["x-workspace-secret"], undefined);
  for (const [method, path] of [["GET", "reports/short"], ["GET", "reports/" + token + "/x"], ["DELETE", "reports/" + token], ["POST", "tests/test_XYZ/share"], ["GET", "tests/test_0123456789ab/share"]]) {
    const r = await proxyApi(req(method, path, { headers, body: method === "POST" ? "{}" : undefined }), path, { env: ENV, fetchImpl: f.impl });
    assert.equal(r.status, 404, method + " " + path);
  }
  assert.equal(f.calls.length, 3);
});

test("listing routes need the workspace; index is public", async () => {
  const f = fakeFetch({ ok: true });
  const headers = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, origin: ORIGIN, "content-type": "application/json" };
  for (const method of ["POST", "DELETE"]) {
    const path = "sites/site_0123456789ab/list";
    const r = await proxyApi(req(method, path, { headers, body: method === "POST" ? "{}" : undefined }), path, { env: ENV, fetchImpl: f.impl });
    assert.equal(r.status, 200, method);
    assert.equal(f.calls.at(-1).init.headers["x-workspace-secret"], SECRET);
  }
  const pub = await proxyApi(req("GET", "index"), "index", { env: ENV, fetchImpl: f.impl });
  assert.equal(pub.status, 200);
  assert.equal(f.calls.at(-1).init.headers["x-workspace-secret"], undefined);
  for (const [method, path] of [["GET", "sites/site_0123456789ab/list"], ["POST", "sites/site_XYZ/list"], ["POST", "index"]]) {
    const r = await proxyApi(req(method, path, { headers, body: method === "POST" ? "{}" : undefined }), path, { env: ENV, fetchImpl: f.impl });
    assert.equal(r.status, 404, method + " " + path);
  }
});

test("compare activity is forwarded with the workspace", async () => {
  const f = fakeFetch({ ok: true });
  const headers = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, origin: ORIGIN, "content-type": "application/json" };
  const r = await proxyApi(req("POST", "activity/compare", { headers, body: '{"sites":2,"passed":1}' }), "activity/compare", { env: ENV, fetchImpl: f.impl });
  assert.equal(r.status, 200);
  assert.equal(f.calls[0].url, "https://backend.test/activity/compare");
  assert.equal((await proxyApi(req("GET", "activity/compare", { headers }), "activity/compare", { env: ENV, fetchImpl: f.impl })).status, 404);
});

test("query strings pass through", async () => {
  const f = fakeFetch({ ok: true, results: [] });
  await proxyApi(new Request(ORIGIN + "/api/nanda/search?q=travel"), "nanda/search", { env: ENV, fetchImpl: f.impl });
  assert.ok(f.calls[0].url.endsWith("/nanda/search?q=travel"));
});
