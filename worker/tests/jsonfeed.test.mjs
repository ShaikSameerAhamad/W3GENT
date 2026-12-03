// Differentiator 5: JSON Feed (jsonfeed.org) is a feed shape: items are named by `id`, their
// numbers are in `_w3gent`, and date_modified is the source time.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFeedItem, feedItems } from "../src/watch-core.js";

export const JSONFEED = {
  version: "https://jsonfeed.org/version/1.1",
  title: "Repair slots",
  items: [
    { id: "screen", title: "Screen", date_modified: "2026-12-03T10:00:00Z", stock: 99, _w3gent: { stock: 3, revision: 7, id: "other" } },
    { id: "battery", title: "Battery" },
  ],
};

test("a JSON Feed item is read by its id, from _w3gent only", () => {
  assert.deepEqual(readFeedItem(JSON.stringify(JSONFEED), "id", "screen", "stock"), { ok: true, value: 3, revision: "7", sourceTime: "2026-12-03T10:00:00Z" });
  assert.deepEqual(readFeedItem(JSON.stringify(JSONFEED), "id", "other", "stock"), { ok: false, reason: "item_not_found" });
  assert.deepEqual(readFeedItem(JSON.stringify(JSONFEED), "id", "battery", "stock"), { ok: false, reason: "field_missing" });
  assert.deepEqual(Object.keys(feedItems(JSONFEED).items[1]), ["id"]);
});

test("a plain feed is unchanged", () => {
  const plain = { version: "2", items: [{ sku: "A", stock: 1 }] };
  assert.deepEqual(feedItems(plain).items, plain.items);
  assert.equal(feedItems({ items: "x" }), null);
  assert.equal(feedItems(null), null);
});
