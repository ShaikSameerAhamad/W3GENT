// Differentiator 3: stopping a callback, and the public key that signs callbacks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyApi, WORKSPACE_COOKIE } from "../src/server/backend.js";
import { fetchEventsKey } from "../src/server/index-json.js";

const ORIGIN = "https://w3gent.example";
const ENV = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "backend-secret-value" };
const cookie = { cookie: `${WORKSPACE_COOKIE}=${"Q".repeat(43)}`, origin: ORIGIN };

test("stopping a callback needs the workspace and its own origin", async () => {
  const path = "watches/wat_0123456789ab/callback";
  const run = async (headers) => (await proxyApi(new Request(ORIGIN + "/api/" + path, { method: "DELETE", headers }), path, { env: ENV, fetchImpl: async () => new Response("{}") })).status;
  assert.equal(await run(cookie), 200);
  assert.equal(await run({ origin: ORIGIN }), 401);
  assert.equal(await run({ ...cookie, origin: "https://evil.example" }), 403);
});

test("the events key is served as a public PEM, and only a PEM", async () => {
  const pem = "-----BEGIN PUBLIC KEY-----\nMCowBQ==\n-----END PUBLIC KEY-----\n";
  const asked = [];
  const ok = await fetchEventsKey({ env: ENV, fetchImpl: async (u) => (asked.push(String(u)), new Response(pem, { headers: { "x-key-fingerprint": "sha256:ab" } })) });
  assert.equal(asked[0], "https://backend.test/events/key");
  assert.equal(await ok.text(), pem);
  assert.equal(ok.headers.get("access-control-allow-origin"), "*");
  assert.equal(ok.headers.get("x-key-fingerprint"), "sha256:ab");
  assert.equal((await fetchEventsKey({ env: ENV, fetchImpl: async () => new Response("nope") })).status, 503);
});
