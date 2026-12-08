// The built chat runtime does not repeat an action, ask again after Decline, or lose a receipt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildTemp, haveOffline, skipReason } from "./build-helper.mjs";

const skip = skipReason(haveOffline);
const runtime = skip ? null : join(await buildTemp(), "public", "runtime");
const registry = async () => (await import(pathToFileURL(join(runtime, "actions.js")).href)).ActionRegistry;

const scope = { base: "https://shop.example", network: "parts" };
const run = async (reg, ref, args, id) => (await reg.execute([{ entry: reg.entries.get(ref), args }], async () => true, id))[0];

test("a write already done in this chat is not done again, and its receipt is announced once", { skip }, async () => {
  const ActionRegistry = await registry();
  globalThis.w3gentWrites = new Map();
  const seen = [];
  const listen = (e) => seen.push(e.detail);
  const target = new EventTarget();
  globalThis.dispatchEvent = (e) => target.dispatchEvent(e);
  target.addEventListener("w3gent:receipt", listen);
  let calls = 0;
  const reg = new ActionRegistry();
  const ref = reg.register(scope, { name: "reserve", description: "reserve", effect: "irreversible", inputSchema: { type: "object", properties: { sku: { type: "string" }, quantity: { type: "integer" } } } }, async () => ({ ok: true, reference: "VP-" + ++calls }));
  assert.equal((await run(reg, ref, { sku: "A" }, "1")).status, "succeeded");
  const again = await run(reg, ref, { sku: "A", quantity: 1 }, "2");
  assert.equal(again.status, "not_repeated");
  assert.match(again.message, /VP-1/);
  assert.equal(calls, 1);
  assert.equal((await run(reg, ref, { sku: "A", quantity: 2 }, "2b")).status, "succeeded");
  assert.equal((await run(reg, ref, { sku: "B" }, "3")).status, "succeeded");
  assert.deepEqual(seen.map((s) => [s.origin, s.action, s.result.reference]), [["https://shop.example", "reserve", "VP-1"], ["https://shop.example", "reserve", "VP-2"], ["https://shop.example", "reserve", "VP-3"]]);
});

test("an unknown outcome is not tried again; a refused one may be", { skip }, async () => {
  const ActionRegistry = await registry();
  globalThis.w3gentWrites = new Map();
  let calls = 0;
  const reg = new ActionRegistry();
  const make = (name, answer) => reg.register(scope, { name, description: name, effect: "irreversible", inputSchema: { type: "object", properties: { note: { type: "string" } } } }, async () => (calls++, answer()));
  const lost = make("lost", () => ({ ok: false, outcome: "unknown" }));
  const broke = make("broke", () => { throw new Error("closed"); });
  const refused = make("refused", () => ({ ok: false, error: "sold out" }));
  for (const ref of [lost, broke]) {
    await run(reg, ref, { note: "x" }, ref + "1");
    assert.equal((await run(reg, ref, { note: "x" }, ref + "2")).status, "not_repeated");
  }
  await run(reg, refused, {}, "r1");
  assert.equal((await run(reg, refused, {}, "r2")).status, "succeeded");
  assert.equal(calls, 4);
});

test("after Decline the same shop is not asked again until the next turn", { skip }, () => {
  const engine = readFileSync(join(runtime, "engine.js"), "utf8");
  assert.match(engine, /this\.declined\?\.has\(info\.peerOrigin\)/);
  assert.match(engine, /this\.declined = new Set\(\);/);
  assert.match(readFileSync(join(runtime, "runner.js"), "utf8"), /not a timeout or an error/);
  // The front agent gets no workspace tools, so it has to hand over.
  assert.ok(readFileSync(join(runtime, "runner.js"), "utf8").includes('spec.name === "front_coordinator")) continue;'));
  // The date is not typed into the person's message; the runtime supplies it at the tool.
  assert.doesNotMatch(engine, /Today is/);
  const runner = readFileSync(join(runtime, "runner.js"), "utf8");
  assert.ok(runner.includes("datedSchema(action.inputSchema)"));
  assert.ok(runner.includes("network.config?.cruse && ctx.isTop && spec.name === ctx.frontMan"));
  assert.ok(readFileSync(join(runtime, "actions.js"), "utf8").includes("resolveDates(plan[i].args)"));
  // The refusal is stated by code, whatever the model says.
  assert.match(readFileSync(join(runtime, "ui.js"), "utf8"), /so it was not contacted/);
});
