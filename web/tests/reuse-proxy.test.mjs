import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyApi, routeTimeout, WORKSPACE_COOKIE } from "../src/server/backend.js";

const ORIGIN = "https://w3gent.example";
const ENV = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "backend-secret-value" };
const SECRET = "Q".repeat(43);
const T = "T".repeat(43);

function fakeFetch() {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  };
  return { calls, impl };
}
const req = (method, path, headers = {}) => new Request(ORIGIN + "/api/" + path, { method, headers, body: method === "POST" ? "{}" : undefined });

test("reuse routes need the workspace; embed routes are public", async () => {
  const cookie = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, origin: ORIGIN };
  for (const [method, path] of [
    ["POST", "sites/site_0123456789ab/capabilities"],
    ["GET", "capabilities"],
    ["POST", "capabilities/cap_0123456789ab/shares"],
    ["GET", "shares"],
    ["POST", "shares/shr_0123456789ab/pause"],
    ["POST", "shares/shr_0123456789ab/resume"],
    ["POST", "shares/shr_0123456789ab/revoke"],
    ["GET", "sites/site_0123456789ab/site-shares"],
    ["GET", "widgets"],
    ["GET", "widgets/options"],
    ["POST", "widgets"],
    ["POST", "widgets/wdg_0123456789ab/pause"],
    ["POST", "widgets/wdg_0123456789ab/resume"],
    ["POST", "widgets/wdg_0123456789ab/revoke"],
    ["POST", "action-attempts"],
  ]) {
    const f = fakeFetch();
    assert.equal((await proxyApi(req(method, path, { origin: ORIGIN }), path, { env: ENV, fetchImpl: f.impl })).status, 401, method + " " + path);
    assert.equal((await proxyApi(req(method, path, cookie), path, { env: ENV, fetchImpl: f.impl })).status, 200, method + " " + path);
    assert.equal(f.calls[0].init.headers["x-workspace-secret"], SECRET);
  }
  for (const [method, path] of [["GET", `embeds/${T}`], ["POST", `embeds/${T}/events`]]) {
    const f = fakeFetch();
    const r = await proxyApi(req(method, path, cookie), path, { env: ENV, fetchImpl: f.impl });
    assert.equal(r.status, 200, method + " " + path);
    assert.equal(f.calls[0].init.headers["x-workspace-secret"], undefined, "an embed never sends a workspace");
  }
  for (const path of ["shares/shr_0123456789ab/delete", "capabilities/cap_xyz/shares", "embeds/short/events", `embeds/${T}/other`]) {
    assert.equal((await proxyApi(req("POST", path, cookie), path, { env: ENV, fetchImpl: fakeFetch().impl })).status, 404, path);
  }
  const events = await proxyApi(req("POST", `embeds/${T}/events`, { origin: "https://evil.example" }), `embeds/${T}/events`, { env: ENV, fetchImpl: fakeFetch().impl });
  assert.equal(events.status, 403, "events need W3GENT's own origin");
});

test("slow routes wait 25 s and others 8 s", async () => {
  for (const [m, p] of [["POST", "sites/site_0123456789ab/list"], ["POST", "sites/site_0123456789ab/verify/check"], ["POST", "sites/site_0123456789ab/capabilities"], ["POST", "capabilities/cap_0123456789ab/shares"]]) {
    assert.equal(routeTimeout(m, p), 25000, p);
  }
  for (const [m, p] of [["GET", "sites"], ["POST", "sites/site_0123456789ab/verify"], ["GET", "shares"], ["GET", "embeds/" + T]]) assert.equal(routeTimeout(m, p), 8000, p);
  // proxyApi uses it: a slow route isn't cut off at 8 s (a 30 ms override cuts a normal route).
  const slowBackend = (url, init) =>
    new Promise((resolve, reject) => {
      const t = setTimeout(() => resolve(new Response("{}", { status: 200 })), 60);
      init.signal.addEventListener("abort", () => (clearTimeout(t), reject(new DOMException("t", "TimeoutError"))));
    });
  const cookie = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, origin: ORIGIN };
  const timeouts = { normal: 30, slow: 25000 };
  assert.equal((await proxyApi(req("GET", "shares", cookie), "shares", { env: ENV, fetchImpl: slowBackend, timeouts })).status, 503);
  assert.equal((await proxyApi(req("POST", "sites/site_0123456789ab/list", cookie), "sites/site_0123456789ab/list", { env: ENV, fetchImpl: slowBackend, timeouts })).status, 200);
});

test("a body that breaks mid-read is 503 backend_unavailable", async () => {
  const broken = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode('{"ok":'));
      c.error(new Error("connection reset"));
    },
  });
  const r = await proxyApi(req("GET", "workspace/state", { cookie: `${WORKSPACE_COOKIE}=${SECRET}` }), "workspace/state", { env: ENV, fetchImpl: async () => new Response(broken, { status: 200 }) });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).reason, "backend_unavailable");
});
