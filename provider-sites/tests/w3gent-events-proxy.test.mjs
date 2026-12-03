// Differentiator 3: Mendwell's proxy passes W3GENT's callbacks (which carry no Origin) to its Worker.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import handler from "../mendwell/api/index.js";
import { parseDeclaration } from "../../worker/src/declaration.js";

const real = globalThis.fetch;
afterEach(() => (globalThis.fetch = real));
process.env.BACKEND_URL = "https://backend.test";
process.env.BACKEND_AUTH = "secret";

const res = () => {
  const r = { headers: {}, code: 0 };
  Object.assign(r, { status: (c) => ((r.code = c), r), setHeader: (k, v) => ((r.headers[k] = v), r), json: (b) => ((r.body = b), r), send: (b) => ((r.body = b), r), end: () => r });
  return r;
};

test("a callback is forwarded with its signature, and a reference lookup with its ref", async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => (calls.push({ url: String(url), init }), new Response(null, { status: 204 }));
  const post = res();
  await handler({ method: "POST", query: { route: "w3gent/events" }, headers: { "w3gent-signature": "c2ln" }, body: { id: "x" } }, post);
  assert.equal(post.code, 204);
  assert.equal(calls[0].url, "https://backend.test/api/w3gent/events");
  assert.equal(calls[0].init.headers["w3gent-signature"], "c2ln");
  assert.equal(calls[0].init.body, '{"id":"x"}');
  await handler({ method: "GET", query: { route: "w3gent/events", ref: "cbr_a", extra: "1" }, headers: {} }, res());
  assert.equal(calls[1].url, "https://backend.test/api/w3gent/events?ref=cbr_a");
});

test("other writes still need Mendwell's own origin", async () => {
  const r = res();
  await handler({ method: "POST", query: { route: "appointments" }, headers: { host: "m.example" }, body: {} }, r);
  assert.equal(r.code, 403);
});

test("Mendwell declares where it hears from W3GENT", () => {
  const d = parseDeclaration(JSON.parse(readFileSync(new URL("../mendwell/public/.well-known/w3gent.json", import.meta.url), "utf8")));
  assert.equal(d.ok, true, d.reason);
  assert.equal(d.declaration.events.endpoint, "https://mendwell-agentic.vercel.app/api/w3gent/events");
});
