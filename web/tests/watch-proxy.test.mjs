import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyApi, routeTimeout, WORKSPACE_COOKIE } from "../src/server/backend.js";

const ORIGIN = "https://w3gent.example";
const ENV = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "backend-secret-value" };
const SECRET = "Q".repeat(43);
const fake = () => {
  const calls = [];
  return { calls, impl: async (url, init) => (calls.push({ url: String(url), init }), new Response("{}", { status: 200 })) };
};
const req = (method, path, headers = {}) => new Request(ORIGIN + "/api/" + path, { method, headers, body: method === "POST" ? "{}" : undefined });

test("push and watch routes need the workspace; the key is public", async () => {
  const cookie = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, origin: ORIGIN };
  for (const [m, p] of [
    ["GET", "push/subscriptions"],
    ["POST", "push/subscriptions"],
    ["DELETE", "push/subscriptions/psb_0123456789ab"],
    ["POST", "push/test"],
    ["POST", "watches/draft"],
    ["POST", "watches"],
    ["GET", "watches"],
    ["GET", "watches/wat_0123456789ab"],
    ["DELETE", "watches/wat_0123456789ab"],
    ["POST", "watches/wat_0123456789ab/pause"],
    ["POST", "watches/wat_0123456789ab/resume"],
    ["POST", "watches/wat_0123456789ab/events/wev_0123456789ab/seen"],
  ]) {
    const f = fake();
    assert.equal((await proxyApi(req(m, p, { origin: ORIGIN }), p, { env: ENV, fetchImpl: f.impl })).status, 401, m + " " + p);
    assert.equal((await proxyApi(req(m, p, cookie), p, { env: ENV, fetchImpl: f.impl })).status, 200, m + " " + p);
  }
  const f = fake();
  assert.equal((await proxyApi(req("GET", "push/key"), "push/key", { env: ENV, fetchImpl: f.impl })).status, 200);
  assert.equal(f.calls[0].init.headers["x-workspace-secret"], undefined);
  for (const p of ["watches/wat_x", "watches/wat_0123456789ab/delete", "push/subscriptions/x"]) {
    assert.equal((await proxyApi(req("POST", p, cookie), p, { env: ENV, fetchImpl: fake().impl })).status, 404, p);
  }
  assert.equal(routeTimeout("POST", "watches"), 25000, "activation reads the provider's feed");
  assert.equal(routeTimeout("POST", "watches/draft"), 25000);
});
