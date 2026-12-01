// O1 Task 1: the proxy allows the owner workspace's new routes and nothing near them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyApi, routeTimeout, WORKSPACE_COOKIE } from "../src/server/backend.js";

const ORIGIN = "https://w3gent.example";
const ENV = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "backend-secret-value" };
const SECRET = "Q".repeat(43);
const fake = () => async () => new Response("{}", { status: 200 });
const req = (method, path, headers = {}) => new Request(ORIGIN + "/api/" + path, { method, headers, body: method === "POST" ? "{}" : undefined });
const SITE = "site_0123456789ab";

test("file checks and dashboard links need the workspace; the file check is a slow route", async () => {
  const cookie = { cookie: `${WORKSPACE_COOKIE}=${SECRET}`, origin: ORIGIN };
  for (const [m, p] of [
    ["POST", `sites/${SITE}/file-check`],
    ["POST", `sites/${SITE}/dashboard`],
    ["DELETE", `sites/${SITE}/dashboard`],
  ]) {
    assert.equal((await proxyApi(req(m, p, { origin: ORIGIN }), p, { env: ENV, fetchImpl: fake() })).status, 401, m + " " + p);
    assert.equal((await proxyApi(req(m, p, cookie), p, { env: ENV, fetchImpl: fake() })).status, 200, m + " " + p);
  }
  for (const [m, p] of [["GET", `sites/${SITE}/dashboard`], ["GET", `sites/${SITE}/file-check`], ["POST", "sites/site_x/file-check"]]) {
    assert.equal((await proxyApi(req(m, p, cookie), p, { env: ENV, fetchImpl: fake() })).status, 404, m + " " + p);
  }
  assert.equal(routeTimeout("POST", `sites/${SITE}/file-check`), 25000);
});
