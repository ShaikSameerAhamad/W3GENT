import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyApi, routeTimeout } from "../src/server/backend.js";

const env = { BACKEND_URL: "https://api.example", BACKEND_AUTH: "k" };

test("the feed check and field lookup are public, slow GET routes", async () => {
  for (const path of ["public/watchable-check", "public/feed-fields"]) {
    let sent;
    const r = await proxyApi(new Request(`https://w3gent.example/api/${path}?origin=x`), path, { env, fetchImpl: async (url, init) => ((sent = { url: String(url), init }), new Response("{}")) });
    assert.equal(r.status, 200);
    assert.equal(sent.url, `https://api.example/${path}?origin=x`);
    assert.equal(sent.init.headers["x-workspace-secret"], undefined);
    assert.equal(routeTimeout("GET", path), 25000);
    assert.equal((await proxyApi(new Request(`https://w3gent.example/api/${path}`, { method: "POST" }), path, { env })).status, 404);
  }
});
