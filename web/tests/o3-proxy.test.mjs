// O3: the kit routes need the workspace; the hook's report route is the one cross-origin write.
import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyApi, WORKSPACE_COOKIE } from "../src/server/backend.js";

const ORIGIN = "https://w3gent.example";
const ENV = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "backend-secret-value" };
const SITE = "site_0123456789ab";
const cookie = { cookie: `${WORKSPACE_COOKIE}=${"Q".repeat(43)}`, origin: ORIGIN };
const run = async (method, path, headers, body = "{}") => {
  const calls = [];
  const r = await proxyApi(new Request(ORIGIN + "/api/" + path, { method, headers, body: method === "POST" ? body : undefined }), path, { env: ENV, fetchImpl: async (url, init) => (calls.push({ url: String(url), init }), new Response(null, { status: 204 })) });
  return { status: r.status, calls };
};

test("the kit routes need the workspace and its own origin", async () => {
  for (const [m, p] of [["GET", `sites/${SITE}/kit`], ["POST", `sites/${SITE}/kit`], ["POST", `sites/${SITE}/kit/feed`], ["POST", `sites/${SITE}/kit/validate`]]) {
    assert.equal((await run(m, p, { origin: ORIGIN })).status, 401, p);
    assert.equal((await run(m, p, cookie)).status, 204, p);
    if (m === "POST") assert.equal((await run(m, p, { ...cookie, origin: "https://evil.example" })).status, 403, p);
  }
});

test("a hook report passes cross-origin with its origin and no workspace secret", async () => {
  const site = "https://shop.example";
  const r = await run("POST", "public/calls", { ...cookie, origin: site, "content-type": "text/plain" }, '{"key":"k","calls":[]}');
  assert.equal(r.status, 204);
  const { url, init } = r.calls[0];
  assert.equal(url, "https://backend.test/public/calls");
  assert.equal(init.headers.origin, site);
  assert.equal(init.headers["x-workspace-secret"], undefined);
  assert.equal(init.body, '{"key":"k","calls":[]}');
  assert.equal((await run("GET", "public/calls", {})).status, 404);
  assert.equal((await run("POST", "sites", { ...cookie, origin: site })).status, 403);
});

test("a provider's change ping passes from its server, with no cookie, origin or secret", async () => {
  const r = await run("POST", "public/changed", { "content-type": "application/json" }, '{"feed":"https://voltparts-agentic.vercel.app/api/public/availability.json"}');
  assert.equal(r.calls.length, 1, "forwarded without an Origin header");
  const { url, init } = r.calls[0];
  assert.equal(url, "https://backend.test/public/changed");
  assert.equal(init.headers["x-workspace-secret"], undefined);
  assert.equal(init.body, '{"feed":"https://voltparts-agentic.vercel.app/api/public/availability.json"}');
  assert.equal((await run("GET", "public/changed", {})).status, 404);
});
