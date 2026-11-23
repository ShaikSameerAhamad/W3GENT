import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { haveOffline, buildTemp } from "./build-helper.mjs";

const ORIGIN = "https://w3gent.example";
let dir;
const read = (f) => readFileSync(join(dir, "public", f), "utf8");
const skip = !haveOffline && "no local copy of the pinned runtime";

before(async () => {
  if (haveOffline) dir = await buildTemp(ORIGIN);
});

test("manifest names an exact network and front agent", { skip }, () => {
  const manifest = JSON.parse(read("agent-manifest.json"));
  const network = JSON.parse(read("w3gent.network.json"));
  assert.equal(manifest.networks[0].name, "w3gent");
  assert.ok(network.tools.some((t) => t.name === manifest.networks[0].front_man));
});

test("two or more agents with delegation", { skip }, () => {
  const network = JSON.parse(read("w3gent.network.json"));
  const names = network.tools.map((t) => t.name);
  const front = network.tools.find((t) => t.name === "front_coordinator");
  for (const s of ["network_specialist", "capability_specialist", "watch_specialist"]) {
    assert.ok(front.tools.includes(s), "front_coordinator should delegate to " + s);
    assert.ok(names.includes(s), s + " should exist");
  }
});

test("no secrets in public files", { skip }, () => {
  for (const f of ["agent-manifest.json", "w3gent.network.json", "links.json"]) {
    assert.doesNotMatch(read(f), /nvapi-|sk-|otk_|BACKEND|Bearer /, f);
  }
});

test("router is the own free endpoint", { skip }, () => {
  const url = JSON.parse(read("agent-manifest.json")).llm_router.base_url;
  assert.ok(url.startsWith(ORIGIN));
  assert.ok(url.endsWith("/api/llm/v1"));
});
