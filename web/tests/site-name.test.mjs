// O1 deploy check: a site is shown by its brand ("VoltParts"), not its network name ("parts_supply").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildSnapshot } from "../src/lib/agentic/snapshot.js";
import { siteDisplayName } from "../src/lib/app/site-name.js";

const fx = (f) => JSON.parse(readFileSync(new URL("./fixtures/voltparts/" + f, import.meta.url), "utf8"));

test("the snapshot keeps the manifest's brand", () => {
  const s = buildSnapshot(fx("agent-manifest.json"), fx("parts_supply.network.json"));
  assert.equal(s.brand, "VoltParts Agent");
  assert.equal(buildSnapshot({ ...fx("agent-manifest.json"), brand: 7 }, fx("parts_supply.network.json")).brand, null);
  assert.equal(buildSnapshot({ ...fx("agent-manifest.json"), brand: "x".repeat(200) }, fx("parts_supply.network.json")).brand.length, 80);
});

test("the display name is the brand without a trailing 'Agent', else the network name", () => {
  assert.equal(siteDisplayName({ networkName: "parts_supply", snapshot: { brand: "VoltParts Agent" } }), "VoltParts");
  assert.equal(siteDisplayName({ networkName: "repair_service", snapshot: { brand: "Mendwell" } }), "Mendwell");
  assert.equal(siteDisplayName({ networkName: "parts_supply", snapshot: { brand: "  " } }), "parts_supply");
  assert.equal(siteDisplayName({ networkName: "parts_supply", snapshot: {} }), "parts_supply");
  assert.equal(siteDisplayName({ networkName: "x", snapshot: { brand: "Agent" } }), "Agent");
  assert.equal(siteDisplayName({ origin: "https://a.example" }), "https://a.example");
});
