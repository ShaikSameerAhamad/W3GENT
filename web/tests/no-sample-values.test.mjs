import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// SaaS refine anti-goal: no made-up, sample or placeholder values, and no "demo" labels, in the app.
// These are the approved mockup's sample values; none may reach the real app's code.
const FORBIDDEN = ["₹5,800", "VP-FAB3CBCB", "ws_f8255fc4857caf41", "ws_3c91d0a7e2b45f18", "188 calls", "Lorem", "demo data"];
const DEMO_TAG = />\s*demo\s*</i;
const root = new URL("../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(ts|tsx|js|mjs)$/.test(name)) yield p;
  }
}

test("the app holds no sample values and no demo labels", () => {
  const hits = [];
  for (const f of files(root)) {
    const text = readFileSync(f, "utf8");
    for (const s of FORBIDDEN) if (text.includes(s)) hits.push(`${f}: ${s}`);
    if (DEMO_TAG.test(text)) hits.push(`${f}: a "demo" tag`);
  }
  assert.deepEqual(hits, []);
});
