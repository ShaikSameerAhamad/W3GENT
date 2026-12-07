// A form is for details a person must fill in. A question in prose stays prose.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const site of ["shared", "voltparts", "mendwell"]) {
  test(`${site}: an offer such as "would you like me to…" makes no Yes / Not now card`, () => {
    const build = readFileSync(new URL(`../${site}/build.mjs`, import.meta.url), "utf8");
    assert.ok(build.includes("cruseIntakeFallback"), "the missing-details form stays");
    assert.ok(!build.includes("continue-choice"));
    assert.ok(!readFileSync(new URL(`../${site}/public/flow.js`, import.meta.url), "utf8").includes('title:"Continue?"'));
  });
}
for (const [site, file] of [["voltparts", "parts_supply"], ["mendwell", "repair_service"]]) {
  test(`${site}: every agent is told to answer in plain text unless details are needed`, () => {
    const net = JSON.parse(readFileSync(new URL(`../${site}/public/${file}.hocon`, import.meta.url), "utf8"));
    for (const a of net.tools.filter((t) => t.instructions)) assert.match(a.instructions, /render_cruse only to collect/);
  });
}
