import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { callWorker, voltEnv, mendEnv, tomorrowIST, KEY } from "./helpers.mjs";

const contact = { contactName: "Asha Rao", contactEmail: "asha@example.com" };
const reserve = async (env, extra = {}) => {
  const sku = extra.sku ?? "BAT-PXL7A-01";
  const quote = await callWorker(worker, env, "GET", `/api/quote?sku=${sku}&quantity=1`);
  return callWorker(worker, env, "POST", "/api/reservations", {
    body: { ...contact, sku, quantity: 1, expectedRevision: quote.json.expectedRevision ?? 1, idempotencyKey: "key-0000000001", ...extra },
  });
};

test("rejects requests without the backend key", async () => {
  const r = await callWorker(worker, voltEnv(), "GET", "/api/catalog", { auth: null });
  assert.equal(r.status, 403);
  assert.equal(r.json.reason, "Unauthorized backend request.");
  const wrong = await callWorker(worker, voltEnv(), "GET", "/api/catalog", { auth: "nope" });
  assert.equal(wrong.status, 403);
});

test("public availability needs no key and sends CORS *", async () => {
  const r = await callWorker(worker, voltEnv(), "GET", "/api/public/availability.json", { auth: null });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual(Object.keys(r.json), ["ok", "currency", "demo", "revision", "updatedAt", "items"]);
  assert.equal(r.json.items.length, 8);
});

test("quote refuses quantity 0 and 4", async () => {
  for (const q of [0, 4]) {
    const r = await callWorker(worker, voltEnv(), "GET", `/api/quote?sku=BAT-PXL7A-01&quantity=${q}`);
    assert.equal(r.json.ok, false);
    assert.equal(r.json.reason, "Quantity must be 1–3.");
  }
});

test("reservation succeeds, decrements stock and bumps revision", async () => {
  const env = voltEnv();
  const before = await callWorker(worker, env, "GET", "/api/quote?sku=BAT-PXL7A-01&quantity=1");
  const r = await reserve(env, { expectedRevision: before.json.expectedRevision });
  assert.equal(r.json.ok, true);
  assert.match(r.json.reference, /^VP-[0-9A-F]{8}$/);
  assert.equal(r.json.total, before.json.unitPrice);
  const after = await callWorker(worker, env, "GET", "/api/quote?sku=BAT-PXL7A-01&quantity=1");
  assert.equal(after.json.available, before.json.available - 1);
  assert.equal(after.json.expectedRevision, before.json.expectedRevision + 1);
  const verify = await callWorker(worker, env, "GET", `/api/reservations/verify?reference=${r.json.reference}&proof=${r.json.proof}`);
  assert.equal(verify.json.status, "reserved");
});

test("same idempotencyKey returns alreadyProcessed with the same reference", async () => {
  const env = voltEnv();
  const first = await reserve(env);
  const second = await reserve(env);
  assert.equal(second.json.alreadyProcessed, true);
  assert.equal(second.json.reference, first.json.reference);
});

test("stale expectedRevision is refused", async () => {
  const r = await reserve(voltEnv(), { expectedRevision: 99 });
  assert.equal(r.json.ok, false);
  assert.equal(r.json.reason, "Inventory changed. Refresh the quote before reserving.");
});

test("out of stock is refused with available count", async () => {
  const r = await reserve(voltEnv(), { sku: "SCR-PXL7A-01" });
  assert.equal(r.json.ok, false);
  assert.equal(r.json.available, 0);
});

test("appointment succeeds; same slot again is refused", async () => {
  const env = mendEnv();
  const body = { ...contact, serviceId: "battery", device: "Google Pixel 7a", date: tomorrowIST(), time: "11:00", idempotencyKey: "appt-00000001" };
  const first = await callWorker(worker, env, "POST", "/api/appointments", { body });
  assert.equal(first.json.ok, true);
  assert.match(first.json.reference, /^MW-/);
  const again = await callWorker(worker, env, "POST", "/api/appointments", { body: { ...body, idempotencyKey: "appt-00000002" } });
  assert.equal(again.json.ok, false);
  assert.equal(again.json.reason, "The requested slot is booked or this request was already processed.");
  const slots = await callWorker(worker, env, "GET", `/api/slots?date=${tomorrowIST()}`);
  assert.equal(slots.json.slots.find((s) => s.time === "11:00").available, false);
});

test("date outside the 10 days is refused", async () => {
  const r = await callWorker(worker, mendEnv(), "GET", "/api/slots?date=2020-01-01");
  assert.equal(r.json.ok, false);
  assert.equal(r.json.validDates.length, 10);
});

test("accepts BACKEND_KEY and legacy BACKEND_SECRET", async () => {
  const modern = await callWorker(worker, voltEnv(), "GET", "/api/catalog");
  assert.equal(modern.status, 200);
  const legacy = await callWorker(worker, voltEnv({ BACKEND_KEY: undefined, BACKEND_SECRET: "legacy-secret-value" }), "GET", "/api/catalog", { auth: "legacy-secret-value" });
  assert.equal(legacy.status, 200);
  const legacyWithNew = await callWorker(worker, voltEnv({ BACKEND_SECRET: "legacy-secret-value" }), "GET", "/api/catalog", { auth: KEY });
  assert.equal(legacyWithNew.status, 200);
});
