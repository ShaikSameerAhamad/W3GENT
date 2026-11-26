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

// Plan 7b: the signed agent index and its public key, public with CORS * and cached an hour.
test("the signed index and its key are public, CORS * and cached an hour; a backend failure is 503", async () => {
  const { fetchSignedIndex } = await import("../src/server/index-json.js");
  const env = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "k" };
  const calls = [];
  const fake = async (url, init) => (calls.push({ url: String(url), init }), String(url).endsWith("/index/agents/key") ? new Response("-----BEGIN PUBLIC KEY-----\nAAA\n-----END PUBLIC KEY-----\n", { headers: { "x-key-fingerprint": "sha256:" + "a".repeat(64) } }) : Response.json({ format: "org.webagents:signed-document-v0" }));
  const idx = await fetchSignedIndex("index", { env, fetchImpl: fake });
  assert.equal(idx.status, 200);
  assert.equal(idx.headers.get("access-control-allow-origin"), "*");
  assert.equal(idx.headers.get("cache-control"), "public, max-age=3600, s-maxage=3600");
  assert.equal((await idx.json()).format, "org.webagents:signed-document-v0");
  const key = await fetchSignedIndex("key", { env, fetchImpl: fake });
  assert.match(key.headers.get("content-type"), /^application\/x-pem-file/);
  assert.equal(key.headers.get("x-key-fingerprint"), "sha256:" + "a".repeat(64));
  assert.match(await key.text(), /BEGIN PUBLIC KEY/);
  assert.equal(calls[0].url, "https://backend.test/index/agents");
  assert.equal(calls[0].init.headers["x-workspace-secret"], undefined);
  const down = await fetchSignedIndex("index", { env, fetchImpl: async () => new Response("x", { status: 503 }) });
  assert.equal(down.status, 503);
  assert.equal((await down.json()).reason, "index_unavailable");
});

// Plan 7b final review: "*.pem" in .gitignore once hid this route from git (and so from any clone).
test("the public key route is not ignored by git", async () => {
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const web = fileURLToPath(new URL("..", import.meta.url));
  let ignored = true;
  try {
    execFileSync("git", ["check-ignore", "-q", "src/app/index.agents.pub.pem/route.ts"], { cwd: web });
  } catch (e) {
    ignored = e.status === 0;
  }
  assert.equal(ignored, false);
});
