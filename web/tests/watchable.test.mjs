// The generator: adds a watch block to what the site already publishes, never replacing it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addWatch } from "../src/lib/app/watchable.js";
import { parseDeclaration } from "../../worker/src/declaration.js";
import { readFileSync } from "node:fs";

const origin = "https://shop.example";
const input = { existing: { status: "none" }, name: "Shop", origin, networkUrl: origin + "/shop_network", actionName: "get_stock", feedUrl: origin + "/feed.json", itemKey: "id", fields: ["stock"] };
const volt = JSON.parse(readFileSync(new URL("../../community/examples/voltparts.w3gent.json", import.meta.url), "utf8"));

test("a new declaration is one W3GENT accepts", () => {
  const r = addWatch(input);
  assert.equal(r.ok, true);
  const p = parseDeclaration(r.declaration);
  assert.equal(p.ok, true, p.reason);
  assert.deepEqual(p.declaration.capabilities.get_stock.watch, { feed_url: origin + "/feed.json", item_key: "id", safe_fields: [{ name: "stock", type: "number" }], min_poll_interval_seconds: 60 });
});

test("an existing declaration keeps everything and gains the watch", () => {
  const o = volt.provider.origin;
  const r = addWatch({ ...input, existing: { status: "found", declaration: volt }, origin: o, networkUrl: "", name: "", actionName: "get_slots", feedUrl: o + "/slots.json" });
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(r.declaration.capabilities.slice(0, 2), volt.capabilities);
  assert.equal(r.declaration.capabilities[2].action_name, "get_slots");
  assert.deepEqual(r.declaration.provider, volt.provider);
  assert.equal(r.replaced, false);
  const again = addWatch({ ...input, existing: { status: "found", declaration: volt }, origin: o, networkUrl: "", actionName: "get_part_availability", feedUrl: o + "/f.json" });
  assert.equal(again.replaced, true);
  assert.equal(again.declaration.capabilities.length, 2);
  assert.equal(again.declaration.capabilities[0].name, "Live part availability");
  assert.equal(parseDeclaration(again.declaration).ok, true);
});

test("it refuses what it can't merge safely", () => {
  const o = volt.provider.origin;
  const found = { status: "found", declaration: volt };
  const cases = [
    [{ existing: { status: "invalid" } }, "existing_invalid"],
    [{ existing: { status: "unavailable" } }, "existing_unavailable"],
    [{ existing: found }, "other_site"],
    [{ existing: found, origin: o, feedUrl: o + "/f.json", networkUrl: o + "/another", }, "other_site"],
    [{ existing: found, origin: o, feedUrl: o + "/f.json", networkUrl: "", actionName: "reserve_part" }, "not_a_read"],
    [{ existing: { status: "found", declaration: { ...volt, extra: 1 } }, origin: o, feedUrl: o + "/f.json", networkUrl: "" }, "existing_invalid"],
    [{ feedUrl: "https://elsewhere.example/f.json" }, "off_origin"],
    [{ networkUrl: "https://elsewhere.example/n" }, "network_url"],
    [{ name: " " }, "name"],
    [{ actionName: "Get Stock" }, "action_name"],
    [{ fields: [] }, "fields"],
  ];
  for (const [over, reason] of cases) assert.deepEqual(addWatch({ ...input, ...over }), { ok: false, reason }, reason);
});

test("review: a replaced watch keeps the provider's slower checks; a full file or too many fields is refused", () => {
  const o = volt.provider.origin;
  const slow = { ...volt, capabilities: [{ ...volt.capabilities[0], watch: { ...volt.capabilities[0].watch, min_poll_interval_seconds: 900 } }] };
  const base = { ...input, origin: o, networkUrl: "", feedUrl: o + "/f.json", existing: { status: "found", declaration: slow } };
  const r = addWatch({ ...base, actionName: "get_part_availability" });
  assert.equal(r.declaration.capabilities[0].watch.min_poll_interval_seconds, 900);
  const full = { ...volt, capabilities: Array.from({ length: 100 }, (_, i) => ({ action_name: "a" + i, effect: "read", reuse: "read" })) };
  assert.deepEqual(addWatch({ ...base, existing: { status: "found", declaration: full } }), { ok: false, reason: "full" });
  assert.deepEqual(addWatch({ ...input, fields: Array.from({ length: 21 }, (_, i) => "f" + i) }), { ok: false, reason: "fields" });
});
