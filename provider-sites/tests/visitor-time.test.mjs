// Mendwell's chat said "The agents did not finish within the 90 seconds" after the visitor started a
// W3GENT watch in W3GENT's own window (21 Dec 2026): the clock ran while they were there. Both shops
// now hold it, with the same module W3GENT uses (community/runtime-fixes/visitor-time.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const at = (rel) => pathToFileURL(fileURLToPath(new URL(rel, ROOT))).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("the shops' visitor-time module is W3GENT's, unchanged", () => {
  assert.equal(readFileSync(new URL("shared/fix-visitor-time.mjs", ROOT), "utf8"), readFileSync(new URL("../community/runtime-fixes/visitor-time.mjs", ROOT), "utf8"));
});

for (const site of ["voltparts", "mendwell"]) {
  test(`${site}: the clock is held while the visitor is in a partner's window`, async () => {
    const { DeadlineClock } = await import(at(`.build/${site}/public/runtime/runner.js`));
    const composition = { deadline: Date.now() + 50 };
    const clock = new DeadlineClock(composition);
    clock.hold();
    await sleep(120);
    assert.equal(clock.signal.aborted, false);
    clock.release();
    assert.ok(composition.deadline > Date.now(), "the deadline moved on by the time held");
    clock.end();
    const runner = readFileSync(new URL(`.build/${site}/public/runtime/runner.js`, ROOT), "utf8");
    assert.match(runner, /clock\?\.hold\(\);\r?\n\s*let receipts;/);
    assert.match(readFileSync(new URL(`.build/${site}/public/runtime/engine.js`, ROOT), "utf8"), /if \(clock\) clock\.hold\(\);/);
  });
}
