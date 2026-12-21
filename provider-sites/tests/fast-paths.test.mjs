// Fewer AI calls per question without losing a check (21 Dec 2026): each rule removes a repeat call.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const agent = (site, file) => JSON.parse(fs.readFileSync(new URL(`../${site}/public/${file}`, import.meta.url), "utf8")).tools[0].instructions;
const mendwell = agent("mendwell", "repair_service.hocon");
const voltparts = agent("voltparts", "parts_supply.hocon");

test("Mendwell asks VoltParts once for SKU, stock and price, and names the SKU", () => {
  assert.match(mendwell, /use parts_supply: ask it for the SKU, stock and price in one request, and give the SKU in your answer\./);
});

test("Mendwell watches with the SKU it already has instead of asking VoltParts again", () => {
  assert.match(mendwell, /Use the SKU already in this chat; don't ask VoltParts again just to get it\./);
});

test("VoltParts answers stock from the compatible-parts lookup and checks again only before a reservation", () => {
  assert.match(voltparts, /use website_find_compatible_parts, which returns live stock and prices \(website_get_parts_catalog when the device is unknown\)\. Call website_get_part_availability right before a reservation or when you have only a SKU\./);
  assert.match(voltparts, /Use website_reserve_part only on an explicit request and after checking current stock\./);
  assert.doesNotMatch(voltparts, /then website_get_part_availability to verify stock/);
});
