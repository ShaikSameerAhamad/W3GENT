import { test } from "node:test";
import assert from "node:assert/strict";
import { indexJsonResponse, fetchIndexJson } from "../src/server/index-json.js";

const body = { version: 1, license: "CC0-1.0", generatedAt: "2026-11-25T00:00:00.000Z", rules: "https://w3gent.vercel.app/app/docs#index-rules", entries: [] };

test("index.json is public, CORS * and cached 5 minutes", async () => {
  const r = await indexJsonResponse(Response.json(body));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  // s-maxage lets Vercel's CDN serve it for 5 minutes (max-age alone caches only in browsers).
  assert.equal(r.headers.get("cache-control"), "public, max-age=300, s-maxage=300, stale-while-revalidate=600");
  assert.match(r.headers.get("content-type"), /^application\/json/);
  assert.deepEqual(await r.json(), body);
});

test("a backend failure is a 503 index_unavailable", async () => {
  const r = await indexJsonResponse(new Response("nope", { status: 500 }));
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { ok: false, reason: "index_unavailable" });
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("the backend is called with the backend key and no workspace secret", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => (calls.push({ url: String(url), init }), Response.json(body));
  const r = await fetchIndexJson({ env: { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "k" }, fetchImpl });
  assert.equal(r.status, 200);
  assert.equal(calls[0].url, "https://backend.test/index");
  assert.equal(calls[0].init.headers["x-demo-auth"], "k");
  assert.equal(calls[0].init.headers["x-workspace-secret"], undefined);
  const down = await fetchIndexJson({ env: {}, fetchImpl });
  assert.equal(down.status, 503);
  const throws = await fetchIndexJson({ env: { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "k" }, fetchImpl: async () => { throw new Error("x"); } });
  assert.equal(throws.status, 503);
});
