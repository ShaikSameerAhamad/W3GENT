// O2 Task 5 (D1 Tasks 3 and 4): a public receipt check link that answers status only, and
// "Who's waiting on W3GENT" in the owner's admin, read server-side with a demand key.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { receiptCheckToken } from "../src/crypto.js";
import { callWorker, voltEnv, mendEnv, tomorrowIST } from "./helpers.mjs";

const contact = { contactName: "Asha Rao", contactEmail: "asha@example.com" };
const SECRETS = { ADMIN_PASSWORD: "correct horse battery", ADMIN_SESSION_KEY: "session-key-for-tests-0123456789" };
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

async function reserve(env) {
  const quote = await callWorker(worker, env, "GET", "/api/quote?sku=BAT-PXL7A-01&quantity=1");
  return callWorker(worker, env, "POST", "/api/reservations", { body: { ...contact, sku: "BAT-PXL7A-01", quantity: 1, expectedRevision: quote.json.expectedRevision, idempotencyKey: "key-0000000001" } });
}
const check = (env, reference, token) => callWorker(worker, env, "GET", `/api/receipts/check?reference=${encodeURIComponent(reference)}&check=${encodeURIComponent(token)}`);

test("the check token is the first 32 hex of sha256 over the proof with its label", async () => {
  const t = await receiptCheckToken("secretproof123");
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("w3gent-receipt-check-v1:secretproof123")));
  assert.equal(t, [...d].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32));
  assert.match(t, /^[0-9a-f]{32}$/);
});

test("a reservation's check token verifies and answers status only", async () => {
  const env = voltEnv();
  const r = await reserve(env);
  assert.equal(r.json.ok, true, r.text);
  assert.equal(r.json.check, await receiptCheckToken(r.json.proof));
  const ok = await check(env, r.json.reference, r.json.check);
  assert.equal(ok.status, 200);
  assert.deepEqual(Object.keys(ok.json), ["ok", "reference", "kind", "status", "createdAt", "demo"]);
  assert.equal(ok.json.kind, "reservation");
  assert.equal(ok.json.status, "reserved");
  for (const secret of ["Asha", "asha@example.com", r.json.proof, "BAT-PXL7A-01", "1250"]) assert.ok(!ok.text.includes(secret), secret);
});

test("a wrong token and an unknown reference answer ok false without saying which", async () => {
  const env = voltEnv();
  const r = await reserve(env);
  const wrong = await check(env, r.json.reference, "0".repeat(32));
  const unknown = await check(env, "VP-NOPE0000", r.json.check);
  for (const x of [wrong, unknown]) {
    assert.equal(x.status, 200);
    assert.deepEqual(x.json, { ok: false, reason: "Receipt not found." });
  }
});

test("the appointment site answers kind appointment", async () => {
  const env = mendEnv();
  const b = await callWorker(worker, env, "POST", "/api/appointments", { body: { ...contact, serviceId: "battery", device: "Google Pixel 7a", date: tomorrowIST(), time: "11:00", idempotencyKey: "key-0000000002" } });
  assert.equal(b.json.ok, true, b.text);
  assert.equal(b.json.check, await receiptCheckToken(b.json.proof));
  const ok = await check(env, b.json.reference, b.json.check);
  assert.equal(ok.json.kind, "appointment");
  assert.equal(ok.json.status, "confirmed");
});

// Who's waiting on W3GENT, in the provider's own admin.
async function admin(env, path = "/admin/demand") {
  const { json } = await callWorker(worker, env, "POST", "/admin/login", { body: { password: SECRETS.ADMIN_PASSWORD }, headers: { "x-client-ip": "203.0.113.9" } });
  return callWorker(worker, env, "GET", path, { headers: { "x-admin-token": json.token } });
}
const KEY = "w3dk_" + "a".repeat(43);
const answer = { ok: true, origin: "https://voltparts-agentic.vercel.app", generatedAt: "2026-12-01T00:00:00.000Z", minGroup: 3, items: [], hiddenItems: 0 };

test("admin demand needs the admin token", async () => {
  const env = voltEnv({ ...SECRETS, SITE_ORIGIN: "https://voltparts-agentic.vercel.app", W3GENT_DEMAND_KEY: KEY });
  const r = await callWorker(worker, env, "GET", "/admin/demand");
  assert.equal(r.status, 401);
});

test("with no key it answers configured false and fetches nothing", async () => {
  let fetched = 0;
  globalThis.fetch = async () => {
    fetched++;
    return new Response("{}");
  };
  const r = await admin(voltEnv({ ...SECRETS, SITE_ORIGIN: "https://voltparts-agentic.vercel.app" }));
  assert.deepEqual(r.json, { ok: true, configured: false });
  assert.equal(fetched, 0);
});

test("it sends the key only to W3GENT's origin, for this site's origin", async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), auth: new Headers(init?.headers).get("authorization") });
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  const r = await admin(mendEnv({ ...SECRETS, SITE_ORIGIN: "https://mendwell-agentic.vercel.app", W3GENT_DEMAND_KEY: KEY }));
  assert.deepEqual(r.json, { ok: true, configured: true, demand: answer });
  assert.deepEqual(calls, [{ url: "https://w3gent.vercel.app/api/public/demand?origin=https%3A%2F%2Fmendwell-agentic.vercel.app", auth: "Bearer " + KEY }]);
});

test("a 401 from W3GENT gives the new-key sentence; anything else is unavailable", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: false, reason: "invalid_key" }), { status: 401 });
  const env = voltEnv({ ...SECRETS, SITE_ORIGIN: "https://voltparts-agentic.vercel.app", W3GENT_DEMAND_KEY: KEY });
  assert.deepEqual((await admin(env)).json, { ok: false, reason: "W3GENT refused this key. Create a new one on W3GENT." });
  globalThis.fetch = async () => {
    throw new TypeError("down");
  };
  assert.deepEqual((await admin(env)).json, { ok: false, reason: "W3GENT is unavailable. Try again later." });
});
