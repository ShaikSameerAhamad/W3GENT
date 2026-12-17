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

// Open 1: sites the person chose ("Use in chat") are partner tools of W3GENT's network specialist only.
const CHOSEN = [
  { name: "Book Barn", url: "https://books.example/front" },
  { name: "Second Front", url: "https://other.example/front" },
  { name: "Clash", url: "https://clash.example/parts_supply" },
];
const useChosen = (list) => {
  const data = new Map([["w3gent.chatSites", JSON.stringify(list)]]);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) } });
};
const runnerModule = async () => import(pathToFileURL(join(runtime, "runner.js")).href);
const VOLT = "https://voltparts-agentic.vercel.app/parts_supply";
const toolCtx = (isTop) => ({
  isTop, baseOrigin: "https://w3gent.vercel.app", frontMan: "front_coordinator", trace: { note() {} },
  network: { name: "w3gent", config: {}, linkLabels: {}, classifyTool: (ref) => ({ kind: String(ref).startsWith("https://") ? "remote" : "missing", ref }) },
});

test("chosen sites are partner tools of the top network specialist only, and ours keep their names", { skip }, async () => {
  const { buildToolTable } = await runnerModule();
  useChosen(CHOSEN);
  const { toolByName } = await buildToolTable(toolCtx(true), { name: "network_specialist", tools: [VOLT] }, [], null);
  assert.equal(toolByName.get("parts_supply").url, VOLT);
  const chosen = [...toolByName.entries()].filter(([, e]) => e.chosen);
  assert.deepEqual(chosen.map(([, e]) => [e.url, e.label]), CHOSEN.map((s) => [s.url, s.name]));
  assert.equal(new Set(toolByName.keys()).size, 4);
  assert.ok(toolByName.has("front"));
  assert.ok(toolByName.has("front_other_example"));
  assert.ok(toolByName.has("parts_supply_clash_example"));
  for (const [ctx, spec] of [[toolCtx(true), { name: "watch_specialist", tools: [] }], [toolCtx(false), { name: "network_specialist", tools: [] }]]) {
    const { toolByName: other } = await buildToolTable(ctx, spec, [], null);
    assert.equal([...other.values()].filter((e) => e.chosen).length, 0);
  }
  useChosen([{ name: "Bad", url: "javascript:alert(1)" }]);
  const { toolByName: none } = await buildToolTable(toolCtx(true), { name: "network_specialist", tools: [VOLT] }, [], null);
  assert.deepEqual([...none.keys()], ["parts_supply"]);
});

test("a chosen site's consent card shows the whole request; others stay short", { skip }, async () => {
  const { dispatchToolCall } = await runnerModule();
  useChosen(CHOSEN);
  const seen = [];
  const ctx = { ...toolCtx(true), requestConsent: async (info) => (seen.push(info), "decline") };
  const long = "x".repeat(400);
  await dispatchToolCall(ctx, { kind: "remote", url: CHOSEN[0].url, label: "Book Barn", chosen: true }, { request: long }, null, []);
  await dispatchToolCall(ctx, { kind: "remote", url: VOLT, label: "VoltParts" }, { request: long }, null, []);
  assert.deepEqual(seen.map((i) => i.full === true), [true, false]);
  const ui = readFileSync(join(runtime, "ui.js"), "utf8");
  assert.ok(ui.includes("info.full ? info.requestText : info.requestText.slice(0, 140)"));
});

test("the top turn allows chosen origins, and forgets one switched off", { skip }, async () => {
  const { Engine } = await import(pathToFileURL(join(runtime, "engine.js")).href);
  const engine = new Engine({ originUrl: "https://w3gent.vercel.app" });
  engine.loadTop = async () => { throw new Error("no network in this test"); };
  engine.runtimeAllowedPeers.add("https://linked.example");
  const turn = async () => { try { await engine.runTurn("hi"); } catch {} };
  useChosen([CHOSEN[0], { name: "Linked", url: "https://linked.example/front" }]);
  await turn();
  assert.deepEqual([...engine.runtimeAllowedPeers].sort(), ["https://books.example", "https://linked.example"]);
  useChosen([]);
  await turn();
  assert.deepEqual([...engine.runtimeAllowedPeers], ["https://linked.example"]);
});

test("a chosen partner's change is confirmed on W3GENT's page; VoltParts' and reads are not; Decline runs nothing", { skip }, async () => {
  const { dispatchToolCall } = await runnerModule();
  const ActionRegistry = await registry();
  globalThis.w3gentWrites = new Map();
  useChosen(CHOSEN);
  const reg = new ActionRegistry();
  let ran = 0;
  const make = (base, name, effect) => reg.register({ base, network: "n" }, { name, description: name, effect, availability: "bridge", inputSchema: { type: "object", properties: { note: { type: "string" } } } }, async () => (ran++, { ok: true, reference: "R" + ran }));
  const call = async (base, ref, answer) => {
    const asked = [];
    const ctx = { isTop: false, baseOrigin: base, network: { name: "n" }, manifest: { actions: { agentTools: ["hold", "look"] } }, actions: reg, confirmWebsiteActions: async (items) => (asked.push(items), answer) };
    const receipt = await dispatchToolCall(ctx, { kind: "website", ref }, { note: String(Math.random()) }, null, []);
    return { asked, receipt };
  };
  const books = "https://books.example";
  const volt = "https://voltparts-agentic.vercel.app";
  const yes = await call(books, make(books, "hold", "write"), true);
  assert.equal(yes.asked.length, 1);
  assert.equal(yes.asked[0][0].origin, books);
  assert.equal(yes.receipt.status, "succeeded");
  const before = ran;
  const no = await call(books, reg.catalog({ base: books, network: "n" })[0].ref, false);
  assert.equal(no.asked.length, 1);
  assert.equal(ran, before);
  assert.equal(no.receipt.status, "cancelled");
  assert.equal((await call(books, make(books, "look", "read"), false)).asked.length, 0);
  const ours = await call(volt, make(volt, "hold", "irreversible"), false);
  assert.equal(ours.asked.length, 0);
  assert.equal(ours.receipt.status, "succeeded");
});

test("a chosen site named like a website_ tool, or two with the same long name, never break the tool table", { skip }, async () => {
  const { buildToolTable } = await runnerModule();
  const long = "a".repeat(70);
  useChosen([
    { name: "Trick", url: "https://trick.example/website_get_partner_links" },
    { name: "Long one", url: `https://one.example/${long}` },
    { name: "Long two", url: `https://two.example/${long}` },
  ]);
  const ctx = {
    ...toolCtx(true),
    manifest: { actions: { agentTools: ["get_partner_links"] } },
    actions: { catalog: () => [{ ref: "w3#get_partner_links", name: "get_partner_links", description: "links", effect: "read", availability: "local-only", inputSchema: { type: "object", properties: {} } }] },
  };
  const { toolByName } = await buildToolTable(ctx, { name: "network_specialist", tools: [VOLT] }, [], null);
  assert.equal(toolByName.get("website_get_partner_links").kind, "website");
  const chosen = [...toolByName.entries()].filter(([, e]) => e.chosen);
  assert.equal(chosen.length, 3);
  for (const [name] of chosen) assert.ok(!name.startsWith("website_") && name.length <= 60, name);
  assert.match(toolByName.get(chosen[0][0]) && JSON.stringify((await buildToolTable(ctx, { name: "network_specialist", tools: [] }, [], null)).toolSchemas), /Trick \(trick\.example\)/);
});

test("Always allow is not offered or remembered for a chosen site, whose whole request is shown each time", { skip }, async () => {
  const { Engine } = await import(pathToFileURL(join(runtime, "engine.js")).href);
  const engine = new Engine({ originUrl: "https://w3gent.vercel.app" });
  let asked = 0;
  engine.onConsent = async () => (asked++, "always");
  for (let i = 0; i < 2; i++) assert.equal(await engine.requestConsent({ kind: "network", peerOrigin: "books.example", requestText: "x", full: true }), "allow");
  assert.equal(asked, 2);
  for (let i = 0; i < 2; i++) await engine.requestConsent({ kind: "network", peerOrigin: "voltparts-agentic.vercel.app", requestText: "x" });
  assert.equal(asked, 3);
  // An "always" kept from a short card (a nested hop) does not skip a chosen site's full card.
  await engine.requestConsent({ kind: "network", peerOrigin: "other.example", requestText: "x" });
  await engine.requestConsent({ kind: "network", peerOrigin: "other.example", requestText: "x", full: true });
  assert.equal(asked, 5);
  assert.ok(readFileSync(join(runtime, "ui.js"), "utf8").includes('(info.full ? "" : `<button data-d="always">Always allow</button>`) +'));
});

test("the front agent is told, by code, which chosen sites the network specialist can ask", { skip }, async () => {
  const { buildToolTable } = await runnerModule();
  const spec = { function: { description: "Consults VoltParts and Mendwell.", parameters: { type: "object", properties: {} } } };
  const ctx = { ...toolCtx(true), network: { ...toolCtx(true).network, classifyTool: (ref) => ({ kind: "agent", ref, spec }) } };
  const described = async () => JSON.stringify((await buildToolTable(ctx, { name: "front_coordinator", tools: ["network_specialist"] }, [], null)).toolSchemas);
  useChosen(CHOSEN.slice(0, 2));
  assert.match(await described(), /It can also ask the sites the person chose: Book Barn, Second Front\./);
  useChosen([]);
  assert.doesNotMatch(await described(), /person chose/);
});

// Plan 8: the official Stage 1 check finds the chat by these marks (conformance/how_it_works.md).
test("the chat box and Send carry the official check's data-agent-check marks", { skip }, () => {
  const ui = readFileSync(join(runtime, "ui.js"), "utf8");
  assert.match(ui, /<input id="ns-input" data-agent-check="input" /);
  assert.match(ui, /<button id="ns-send" data-agent-check="send" /);
});

