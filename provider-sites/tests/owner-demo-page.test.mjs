// Shop owner (demo) persona switch on VoltParts (18 Dec 2026): labelled on both sides, reachable
// from the shop's header, and the owner page only changes stock through the shop's own API.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PUB = fileURLToPath(new URL("../voltparts/public/", import.meta.url));
const read = (f) => readFileSync(PUB + f, "utf8");

test("the shop's header switches to the labelled shop owner (demo) view", () => {
  const home = read("index.html");
  assert.match(home, /<nav[^>]*aria-label="View as"[\s\S]*?aria-current="page"[^>]*>Customer<[\s\S]*?href="\/owner-demo"[^>]*>Shop owner \(demo\)</);
});

test("the owner page says it is a demo with sample stock, and switches back", () => {
  const page = read("owner-demo.html");
  assert.match(page, /<title>[^<]*Shop owner \(demo\)/);
  assert.match(page, /<nav[^>]*aria-label="View as"[\s\S]*?href="\/"[^>]*>Customer<[\s\S]*?aria-current="page"[^>]*>Shop owner \(demo\)</);
  assert.match(page, /sample data/i);
  assert.match(page, /password/i);
  assert.match(page, /aria-live="polite"/);
  assert.match(page, /<script type="module" src="\/owner-demo\.js"><\/script>/);
});

test("the owner script reads the catalogue, writes only demo-owner stock, and never uses innerHTML", () => {
  const js = read("owner-demo.js");
  assert.match(js, /fetch\("\/api\/catalog"/);
  assert.match(js, /fetch\("\/api\/demo-owner\/stock"/);
  assert.deepEqual([...js.matchAll(/fetch\("([^"]+)"/g)].map((m) => m[1]).sort(), ["/api\/catalog", "/api/demo-owner/stock"].map((s) => s.replace("\\", "")).sort());
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|eval\(/);
});

test("/owner-demo serves the owner page", () => {
  const config = JSON.parse(readFileSync(fileURLToPath(new URL("../voltparts/vercel.json", import.meta.url)), "utf8"));
  assert.ok(config.rewrites.some((r) => r.source === "/owner-demo" && r.destination === "/owner-demo.html"));
});
