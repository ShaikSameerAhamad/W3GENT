// "Connect with Otari" on both shops opens Otari's current sign-in, one per region (23 Dec 2026: the old
// address answered 404 wrong_host). Same module as W3GENT (community/runtime-fixes/otari-sign-in.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const read = (rel) => readFileSync(new URL(rel, ROOT), "utf8");

test("the shops' Otari sign-in module is W3GENT's, unchanged", () => {
  assert.equal(read("shared/fix-otari-sign-in.mjs"), read("../community/runtime-fixes/otari-sign-in.mjs"));
});

for (const site of ["voltparts", "mendwell"]) {
  test(`${site}: the built chat signs in to Otari on each region's own host`, () => {
    const connect = read(`.build/${site}/public/runtime/otari-connect.js`);
    for (const host of ["https://api.otari.ai", "https://eu.api.otari.ai"]) assert.ok(connect.includes(`"${host}/api/v1/oauth/apps/authorize"`), host);
    assert.ok(!connect.includes('"https://otari.ai/api/v1/oauth'), "the old address is gone");
    assert.ok(read(`.build/${site}/public/runtime/ui.js`).includes('id="ns-connect-otari-eu"'));
    // The browser may only talk to hosts the site's policy names.
    for (const host of ["https://api.otari.ai", "https://eu.api.otari.ai"]) assert.ok(read(`${site}/vercel.json`).includes(host), host);
  });
}
