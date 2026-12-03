// Differentiator 4: making a pair of watches goes through the proxy like any watch.
import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyApi, routeTimeout, WORKSPACE_COOKIE } from "../src/server/backend.js";

const ORIGIN = "https://w3gent.example";
const ENV = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "backend-secret-value" };
const cookie = { cookie: `${WORKSPACE_COOKIE}=${"Q".repeat(43)}`, origin: ORIGIN };
const run = async (method, headers) => (await proxyApi(new Request(ORIGIN + "/api/watch-pairs", { method, headers, body: method === "POST" ? "{}" : undefined }), "watch-pairs", { env: ENV, fetchImpl: async () => new Response("{}") })).status;

test("the pair route needs the workspace and its own origin, and has the slow timeout", async () => {
  assert.equal(await run("POST", cookie), 200);
  assert.equal(await run("POST", { origin: ORIGIN }), 401);
  assert.equal(await run("POST", { ...cookie, origin: "https://evil.example" }), 403);
  assert.equal(await run("GET", cookie), 404);
  assert.equal(routeTimeout("POST", "watch-pairs"), routeTimeout("POST", "watches"));
});
