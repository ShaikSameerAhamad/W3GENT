// W3GENT Events, the pure parts: snapshots, the feed diff, conditions, cursors and names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { itemSnapshot, diffFeed, conditionMatches, matchesParams, signCursor, readCursor, eventTypeName } from "../src/events-core.js";

const SAFE = [{ name: "stock", type: "integer" }, { name: "price", type: "number" }];
const snap = async (o) => itemSnapshot(o, SAFE);
const map = async (obj) => new Map(await Promise.all(Object.entries(obj).map(async ([k, v]) => [k, await snap(v)])));

test("itemSnapshot keeps only safe fields, so another field doesn't change the hash", async () => {
  const a = await snap({ id: "A", stock: 1, price: 5 });
  const b = await snap({ id: "A", stock: 1, price: 5, secret: 1 });
  assert.deepEqual(a.values, { stock: 1, price: 5 });
  assert.equal(a.hash, b.hash);
  assert.match(a.hash, /^[0-9a-f]{64}$/);
  assert.notEqual((await snap({ stock: 2, price: 5 })).hash, a.hash);
});

test("diffFeed finds added, changed (only changed fields in previous) and removed items", async () => {
  const prev = await map({ A: { stock: 0, price: 5 }, B: { stock: 1, price: 2 } });
  const next = await map({ A: { stock: 3, price: 5 }, C: { stock: 9, price: 1 } });
  const out = diffFeed(prev, next);
  const by = Object.fromEntries(out.map((e) => [e.key, e]));
  assert.equal(out.length, 3);
  assert.deepEqual(by.A, { kind: "item.changed", key: "A", values: { stock: 3, price: 5 }, previous: { stock: 0 } });
  assert.deepEqual(by.C, { kind: "item.added", key: "C", values: { stock: 9, price: 1 }, previous: {} });
  assert.deepEqual(by.B, { kind: "item.removed", key: "B", values: { stock: 1, price: 2 }, previous: {} });
  assert.deepEqual(diffFeed(prev, await map({ A: { stock: 0, price: 5 }, B: { stock: 1, price: 2 } })), []);
});

test("a condition matches only when it becomes true", () => {
  const c = { field: "stock", op: "gt", value: 0 };
  assert.equal(conditionMatches(c, { kind: "item.changed", values: { stock: 3, price: 5 }, previous: { stock: 0 } }), true);
  // stock 2 → 3: already true before
  assert.equal(conditionMatches(c, { kind: "item.changed", values: { stock: 3, price: 5 }, previous: { stock: 2 } }), false);
  // only the price changed while in stock
  assert.equal(conditionMatches(c, { kind: "item.changed", values: { stock: 3, price: 4 }, previous: { price: 5 } }), false);
  assert.equal(conditionMatches(c, { kind: "item.added", values: { stock: 3 }, previous: {} }), true);
  assert.equal(conditionMatches(c, { kind: "item.added", values: { stock: 0 }, previous: {} }), false);
  assert.equal(conditionMatches(c, { kind: "item.removed", values: { stock: 3 }, previous: {} }), false);
});

test("matchesParams applies kinds, item and condition", () => {
  const ev = { kind: "item.changed", key: "A", values: { stock: 3 }, previous: { stock: 0 } };
  assert.equal(matchesParams({}, ev), true);
  assert.equal(matchesParams({ kinds: ["item.added"] }, ev), false);
  assert.equal(matchesParams({ item: "B" }, ev), false);
  assert.equal(matchesParams({ item: "A", kinds: ["item.changed"], condition: { field: "stock", op: "gte", value: 1 } }, ev), true);
  assert.equal(matchesParams({ condition: { field: "stock", op: "lt", value: 1 } }, ev), false);
});

test("cursors round-trip and refuse tampering or another key", async () => {
  const env = { EVENTS_CURSOR_KEY: "k1-0123456789abcdef" };
  const c = await signCursor(env, "ef_1", 7);
  assert.deepEqual(await readCursor(env, c), { feedId: "ef_1", seq: 7 });
  const flipped = c.slice(0, 2) + (c[2] === "A" ? "B" : "A") + c.slice(3);
  assert.equal(await readCursor(env, flipped), null);
  assert.equal(await readCursor({ EVENTS_CURSOR_KEY: "other-key-000000000" }, c), null);
  assert.equal(await readCursor(env, "garbage"), null);
  assert.equal(await readCursor(env, 12), null);
});

test("event type names are w3gent.<host>.<action>", () => {
  assert.equal(eventTypeName("https://voltparts.example", "get_part_availability"), "w3gent.voltparts.example.get_part_availability");
});
