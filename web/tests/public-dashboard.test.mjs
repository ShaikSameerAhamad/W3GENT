// O1 Task 5: the public dashboard page reads the Worker server-side, with the backend key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchPublicDashboard } from "../src/server/dashboard.js";

const ENV = { BACKEND_URL: "https://backend.test", BACKEND_AUTH: "backend-secret-value" };
const T = "a".repeat(43);
const fake = (status, body) => {
  const calls = [];
  return { calls, impl: async (url, init) => (calls.push({ url: String(url), init }), new Response(JSON.stringify(body), { status })) };
};

test("a live dashboard comes back with its health, read with the backend key and the visitor's IP", async () => {
  const body = { ok: true, site: { name: "VoltParts", origin: "https://v.example", description: "d" }, health: { checks: [], checkedAt: null, verified: true, listed: true }, generatedAt: "x" };
  const f = fake(200, body);
  const r = await fetchPublicDashboard(T, { env: ENV, fetchImpl: f.impl, ip: "1.2.3.4" });
  assert.equal(r.status, "ok");
  assert.deepEqual(r.data, body);
  assert.equal(f.calls[0].url, "https://backend.test/public/dashboards/" + T);
  assert.equal(f.calls[0].init.headers["x-demo-auth"], "backend-secret-value");
  assert.equal(f.calls[0].init.headers["x-client-ip"], "1.2.3.4");
});
test("paused, missing, malformed tokens and a down backend are told apart", async () => {
  assert.equal((await fetchPublicDashboard(T, { env: ENV, fetchImpl: fake(200, { ok: true, paused: true }).impl })).status, "paused");
  assert.equal((await fetchPublicDashboard(T, { env: ENV, fetchImpl: fake(404, { ok: false, reason: "not_found" }).impl })).status, "not_found");
  const f = fake(200, {});
  assert.equal((await fetchPublicDashboard("bad token", { env: ENV, fetchImpl: f.impl })).status, "not_found");
  assert.equal(f.calls.length, 0, "a malformed token is never sent");
  assert.equal((await fetchPublicDashboard(T, { env: ENV, fetchImpl: fake(503, {}).impl })).status, "unavailable");
  assert.equal((await fetchPublicDashboard(T, { env: {}, fetchImpl: fake(200, {}).impl })).status, "unavailable");
  assert.equal((await fetchPublicDashboard(T, { env: ENV, fetchImpl: async () => { throw new Error("down"); } })).status, "unavailable");
});
