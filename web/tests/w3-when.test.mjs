// The runtime supplies the date where it is used and turns words into days before a site is called.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveDay, resolveDates, datedSchema } from "../agent/w3-when.js";

const NOW = Date.parse("2026-12-08T20:00:00Z"); // already 9 Dec, a Wednesday, in India

test("words become the India date; a real date is untouched", () => {
  assert.equal(resolveDay("today", NOW), "2026-12-09");
  assert.equal(resolveDay("kal", NOW), "2026-12-10");
  assert.equal(resolveDay("Tomorrow", NOW), "2026-12-10");
  assert.equal(resolveDay("friday", NOW), "2026-12-11");
  assert.equal(resolveDay("next wednesday", NOW), "2026-12-16");
  assert.equal(resolveDay("2026-12-20", NOW), "2026-12-20");
});

test("only date arguments are resolved", () => {
  assert.deepEqual(resolveDates({ serviceId: "kal", date: "tomorrow", quantity: 1 }, NOW), { serviceId: "kal", date: "2026-12-10", quantity: 1 });
});

test("only a tool that takes a date is told today's", () => {
  const dated = datedSchema({ type: "object", properties: { date: { type: "string", description: "Day." }, serviceId: { type: "string" } } }, NOW);
  assert.match(dated.properties.date.description, /^Day\. .*Today is 2026-12-09\.$/);
  assert.equal(dated.properties.serviceId.description, undefined);
  const plain = { type: "object", properties: { sku: { type: "string" } } };
  assert.equal(datedSchema(plain, NOW), plain);
});
