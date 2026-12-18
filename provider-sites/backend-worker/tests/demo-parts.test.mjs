// No practice parts (owner, 5 Dec): VoltParts' feed shows only real parts, and there is no restock
// route for W3GENT. Since 18 Dec a visitor may also play the shop owner on VoltParts' own page
// (demo-owner.test.mjs); the hidden demo rows stay hidden and unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { voltEnv, callWorker } from "./helpers.mjs";

const FEED = "/api/public/availability.json";

test("the public feed and the catalogue show no practice parts", async () => {
  const env = voltEnv();
  const items = (await callWorker(worker, env, "GET", FEED, { auth: null })).json.items;
  assert.ok(items.length > 0);
  assert.equal(items.some((i) => i.sku.startsWith("DEMO-")), false);
  for (const path of ["/api/catalog", "/api/parts", "/api/compatibility?device=PXL7A"]) {
    assert.equal((await callWorker(worker, env, "GET", path)).json.parts.some((p) => p.sku.startsWith("DEMO-")), false, path);
  }
});

test("there is no restock route, with or without a key", async () => {
  const env = voltEnv({ DEMO_RESTOCK_KEY: "k" });
  for (const headers of [{}, { "x-w3gent-demo": "k" }]) {
    assert.equal((await callWorker(worker, env, "POST", "/api/public/demo-restock", { body: { sku: "DEMO-PXL7A-01" }, headers })).status, 404);
  }
  const proxy = readFileSync(new URL("../../voltparts/api/index.js", import.meta.url), "utf8");
  assert.equal(proxy.includes("demo-restock"), false);
});
