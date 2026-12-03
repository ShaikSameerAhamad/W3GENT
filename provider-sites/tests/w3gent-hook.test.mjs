// O3: both sites report their shared actions' calls through W3GENT's call hook.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerActions as voltBridge } from "../voltparts/public/bridge/bridge-actions.js";
import { registerActions as mendBridge } from "../mendwell/public/bridge/bridge-actions.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

for (const [site, bridge] of [["voltparts", voltBridge], ["mendwell", mendBridge]]) {
  test(`${site}: every shared action is wrapped by the hook`, () => {
    const defs = [];
    bridge({ register: (d) => defs.push(d) });
    assert.ok(defs.length > 1);
    for (const d of defs) assert.match(d.execute.toString(), /execute\.apply/, d.name);
    assert.equal(read(`${site}/public/bridge/bridge-actions.js`).split('from "./w3gent-calls.js"').length, 2);
    assert.match(read(`${site}/public/bridge/w3gent-calls.js`), /const KEY = "w3rk_[A-Za-z0-9_-]{43}";/);
  });

  test(`${site}: the bridge pages may send reports to W3GENT`, () => {
    const config = JSON.parse(read(`${site}/vercel.json`));
    const csp = config.headers.find((h) => h.source === "/bridge/(.*)").headers.find((h) => h.key === "Content-Security-Policy").value;
    assert.ok(csp.split(";").find((d) => d.trim().startsWith("connect-src")).split(/\s+/).includes("https://w3gent.vercel.app"));
  });
}
