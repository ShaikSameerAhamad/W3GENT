import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { issueToken, verifyToken } from "../src/admin.js";
import { callWorker, voltEnv, mendEnv, tomorrowIST } from "./helpers.mjs";

const SECRETS = { ADMIN_PASSWORD: "correct horse battery", ADMIN_SESSION_KEY: "session-key-for-tests-0123456789" };
const volt = () => voltEnv(SECRETS);
const mend = () => mendEnv(SECRETS);

async function login(env, password = SECRETS.ADMIN_PASSWORD, ip = "203.0.113.9") {
  return callWorker(worker, env, "POST", "/admin/login", { body: { password }, headers: { "x-client-ip": ip } });
}
async function admin(env, method, path, body) {
  const { json } = await login(env);
  return callWorker(worker, env, method, path, { body, headers: { "x-admin-token": json.token } });
}

test("login with the right password returns a token that verifies; wrong password 401", async () => {
  const env = volt();
  const ok = await login(env);
  assert.equal(ok.json.ok, true);
  assert.ok(await verifyToken(env, ok.json.token, Date.now()));
  assert.ok(ok.json.expiresAt > Date.now() + 7100000);
  const bad = await login(env, "wrong");
  assert.equal(bad.status, 401);
  assert.deepEqual(bad.json, { ok: false, reason: "Wrong password." });
});

test("6th login attempt from one IP in 15 min → 429, even with the right password", async () => {
  const env = volt();
  for (let i = 0; i < 5; i++) await login(env, "wrong");
  const sixth = await login(env);
  assert.equal(sixth.status, 429);
  assert.equal(sixth.json.reason, "Too many attempts. Try again in 15 minutes.");
  assert.equal((await login(env, SECRETS.ADMIN_PASSWORD, "198.51.100.4")).status, 200, "another IP is not blocked");
});

test("missing, tampered and expired tokens → 401", async () => {
  const env = volt();
  assert.equal((await callWorker(worker, env, "GET", "/admin/inventory")).status, 401);
  const { token } = await issueToken(env, Date.now());
  const tampered = token.slice(0, -2) + (token.endsWith("A") ? "BB" : "AA");
  assert.equal((await callWorker(worker, env, "GET", "/admin/inventory", { headers: { "x-admin-token": tampered } })).status, 401);
  const old = await issueToken(env, Date.now() - 7300000);
  assert.equal((await callWorker(worker, env, "GET", "/admin/inventory", { headers: { "x-admin-token": old.token } })).status, 401);
});

test("token from MODE b is rejected by MODE a", async () => {
  const { token } = await issueToken(mend(), Date.now());
  assert.equal((await callWorker(worker, volt(), "GET", "/admin/inventory", { headers: { "x-admin-token": token } })).status, 401);
});

test("stock save updates stock, revision, inventory_revision and writes an admin stock_event", async () => {
  const env = volt();
  const inv = await admin(env, "GET", "/admin/inventory");
  const part = inv.json.parts.find((p) => p.sku === "SCR-PXL7A-01");
  assert.equal(part.stock, 0);
  const saved = await admin(env, "POST", "/admin/stock", { sku: "SCR-PXL7A-01", stock: 3, expectedRevision: part.revision });
  assert.deepEqual(saved.json, { ok: true, sku: "SCR-PXL7A-01", stock: 3, revision: part.revision + 1 });
  const pub = await callWorker(worker, env, "GET", "/api/public/availability.json", { auth: null });
  assert.equal(pub.json.items.find((i) => i.sku === "SCR-PXL7A-01").stock, 3);
  assert.equal(pub.json.revision, 2);
  const after = await admin(env, "GET", "/admin/inventory");
  assert.deepEqual(after.json.events[0], { sku: "SCR-PXL7A-01", previous_stock: 0, next_stock: 3, changed_at: after.json.events[0].changed_at, source: "admin" });
});

test("stock save with stale revision → 409 and changes nothing", async () => {
  const env = volt();
  const r = await admin(env, "POST", "/admin/stock", { sku: "SCR-PXL7A-01", stock: 5, expectedRevision: 999 });
  assert.equal(r.status, 409);
  assert.equal(r.json.reason, "Stock changed since you loaded this page. Reload and try again.");
  const inv = await admin(env, "GET", "/admin/inventory");
  assert.equal(inv.json.parts.find((p) => p.sku === "SCR-PXL7A-01").stock, 0);
  assert.equal(inv.json.events.length, 0);
});

test("stock -1, 100, 2.5 → 400", async () => {
  const env = volt();
  for (const stock of [-1, 100, 2.5]) {
    const r = await admin(env, "POST", "/admin/stock", { sku: "SCR-PXL7A-01", stock, expectedRevision: 1 });
    assert.equal(r.status, 400);
  }
});

test("inventory masks emails and never returns proof", async () => {
  const env = volt();
  const quote = await callWorker(worker, env, "GET", "/api/quote?sku=BAT-S22-01&quantity=1");
  const res = await callWorker(worker, env, "POST", "/api/reservations", {
    body: { contactName: "Asha Rao", contactEmail: "asha@example.com", sku: "BAT-S22-01", quantity: 1, expectedRevision: quote.json.expectedRevision, idempotencyKey: "admin-mask-0001" },
  });
  const inv = await admin(env, "GET", "/admin/inventory");
  const row = inv.json.reservations[0];
  assert.equal(row.reference, res.json.reference);
  assert.equal(row.email, "a***@example.com");
  assert.ok(!inv.text.includes(res.json.proof));
  assert.ok(!inv.text.includes("asha@example.com"));
  assert.ok(!inv.text.includes("Asha Rao"));
});

test("block a free slot → slots show it unavailable and booking it is refused; unblock restores it", async () => {
  const env = mend();
  const date = tomorrowIST();
  const blocked = await admin(env, "POST", "/admin/slots", { date, time: "14:00", blocked: true });
  assert.deepEqual(blocked.json, { ok: true, slotAt: `${date}T14:00:00`, blocked: true });
  let slots = await callWorker(worker, env, "GET", `/api/slots?date=${date}`);
  assert.equal(slots.json.slots.find((s) => s.time === "14:00").available, false);
  const booking = await callWorker(worker, env, "POST", "/api/appointments", {
    body: { contactName: "Asha Rao", contactEmail: "asha@example.com", serviceId: "battery", device: "Google Pixel 7a", date, time: "14:00", idempotencyKey: "blocked-0001" },
  });
  assert.deepEqual(booking.json, { ok: false, reason: "That slot isn't available." });
  await admin(env, "POST", "/admin/slots", { date, time: "14:00", blocked: false });
  slots = await callWorker(worker, env, "GET", `/api/slots?date=${date}`);
  assert.equal(slots.json.slots.find((s) => s.time === "14:00").available, true);
  const schedule = await admin(env, "GET", "/admin/schedule");
  assert.deepEqual(schedule.json.blocked, []);
  assert.deepEqual(schedule.json.times, ["09:30", "11:00", "14:00", "16:30"]);
  assert.equal(schedule.json.dates.length, 10);
});

test("block a booked slot → 409", async () => {
  const env = mend();
  const date = tomorrowIST();
  await callWorker(worker, env, "POST", "/api/appointments", {
    body: { contactName: "Asha Rao", contactEmail: "asha@example.com", serviceId: "battery", device: "Google Pixel 7a", date, time: "09:30", idempotencyKey: "booked-0001" },
  });
  const r = await admin(env, "POST", "/admin/slots", { date, time: "09:30", blocked: true });
  assert.equal(r.status, 409);
  assert.equal(r.json.reason, "That slot has an appointment and can't be blocked.");
  const schedule = await admin(env, "GET", "/admin/schedule");
  assert.equal(schedule.json.appointments.length, 1);
  assert.deepEqual(Object.keys(schedule.json.appointments[0]), ["reference", "serviceId", "deviceId", "slotAt"]);
});

test("block a date outside the 10 days or an unlisted time → 400", async () => {
  const env = mend();
  assert.equal((await admin(env, "POST", "/admin/slots", { date: "2020-01-01", time: "09:30", blocked: true })).status, 400);
  assert.equal((await admin(env, "POST", "/admin/slots", { date: tomorrowIST(), time: "10:00", blocked: true })).status, 400);
});

test("site-specific admin routes are 404 on the other site", async () => {
  assert.equal((await admin(volt(), "GET", "/admin/schedule")).status, 404);
  assert.equal((await admin(mend(), "GET", "/admin/inventory")).status, 404);
});

test("admin without ADMIN_PASSWORD set → 503", async () => {
  const r = await login(voltEnv());
  assert.equal(r.status, 503);
});

test("public availability.json unchanged in shape", async () => {
  const r = await callWorker(worker, volt(), "GET", "/api/public/availability.json", { auth: null });
  assert.deepEqual(Object.keys(r.json), ["ok", "currency", "demo", "revision", "updatedAt", "items"]);
  assert.deepEqual(Object.keys(r.json.items[0]), ["sku", "stock", "price", "deviceId", "category", "revision"]);
});
