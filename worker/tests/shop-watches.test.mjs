// Open 3: watching price or stock on a WooCommerce shop that published no W3GENT file.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { runWatches, recheckWatchDeclarations, pushPayload } from "../src/watch-run.js";
import { env, callWorker, S1 } from "./helpers.mjs";
import { VOLT_DECL } from "./reuse-helpers.mjs";

const SHOP = "https://shop.example";
const PAGE = SHOP + "/product/trail-sticker/";
const API = SHOP + "/wp-json/wc/store/v1/products?slug=trail-sticker";
const REAL = JSON.parse(readFileSync(new URL("./fixtures/woo-product.json", import.meta.url), "utf8"))[0];
const product = (price = "500", inStock = true, over = {}) => [{ ...REAL, ...over, prices: { ...REAL.prices, price }, is_in_stock: inStock }];

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

// state.api: the Store API answer (array, string, status number or "redirect"); state.decl: the
// shop's /.well-known/w3gent.json (null = 404). Every request is logged.
function serve(state) {
  state.log = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    state.log.push(u);
    const answer = (v) => (typeof v === "number" ? new Response("x", { status: v }) : v === "redirect" ? new Response("", { status: 301, headers: { location: "https://www.shop.example/" } }) : new Response(typeof v === "string" ? v : JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } }));
    if (u === SHOP + "/.well-known/w3gent.json" || u === "https://www.shop.example/.well-known/w3gent.json") return state.decl ? answer(state.decl) : new Response("no", { status: 404 });
    if (u === API) return answer(state.api);
    if (u === "https://www.shop.example/wp-json/wc/store/v1/products?slug=trail-sticker") return state.wwwApi === undefined ? new Response("no", { status: 404 }) : answer(state.wwwApi);
    return new Response("not found", { status: 404 });
  };
}

const call = (e, method, path, body) => callWorker(worker, e, method, path, { secret: S1, body });
const start = (over = {}) => ({ url: PAGE, field: "price", op: "lte", value: 4, cadence: 900, ...over });

async function fresh(state = {}, envOver = {}) {
  const s = { api: product(), decl: null, ...state };
  serve(s);
  const e = env(envOver);
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  return { e, s };
}
const row = (e, id) => e.DB.prepare("SELECT * FROM watches WHERE id=?").bind(id).first();
const events = async (e) => (await e.DB.prepare("SELECT * FROM watch_events").all()).results;
const due = (e, id) => e.DB.prepare("UPDATE watches SET due_at='2000-01-01T00:00:00.000Z' WHERE id=?").bind(id).run();

test("a draft reads the product: its name, price, page and the label, and says whether it's true now", async () => {
  const { e } = await fresh();
  const r = await call(e, "POST", "/watches/shop/draft", start());
  assert.equal(r.status, 200, r.text);
  const d = r.json.draft;
  assert.deepEqual(d.provider, { name: "shop.example", origin: SHOP });
  assert.equal(d.item, "trail-sticker");
  assert.equal(d.itemName, "Trail & Road Sticker");
  assert.equal(d.pageUrl, PAGE);
  assert.equal(d.currency, "USD");
  assert.equal(d.current.value, 5);
  assert.equal(d.trueNow, false);
  assert.equal(d.source, "woocommerce");
  assert.equal(d.label, "Not declared by this shop");
  assert.equal(d.receipt, "No receipt: you finish on the shop's page.");
});

test("each refusal has its own reason", async () => {
  const { e, s } = await fresh();
  const reason = async (body, status) => {
    const r = await call(e, "POST", "/watches/shop/draft", body);
    assert.equal(r.status, status, r.text);
    return r.json.reason;
  };
  assert.equal(await reason(start({ url: SHOP + "/category/stickers/" }), 422), "not_a_product_page");
  assert.equal(await reason(start({ cadence: 60 }), 400), "invalid_watch");
  assert.equal(await reason(start({ field: "stock" }), 400), "invalid_watch");
  assert.equal(await reason(start({ field: "in_stock", op: "gt", value: 0 }), 400), "invalid_watch");
  assert.equal(await reason(start({ extra: 1 }), 400), "invalid_watch");
  s.api = "<!doctype html><html>Please log in</html>";
  assert.equal(await reason(start(), 502), "not_readable");
  s.api = 403;
  assert.equal(await reason(start(), 502), "not_readable");
  s.api = product("500", true, { type: "variable" });
  assert.equal(await reason(start(), 422), "price_range");
  s.api = [];
  assert.equal(await reason(start(), 422), "product_not_found");
  s.api = product();
  s.decl = { ...VOLT_DECL, provider: { ...VOLT_DECL.provider, origin: SHOP, network_url: SHOP + "/parts_supply" }, capabilities: VOLT_DECL.capabilities.map(({ watch, ...c }) => c) };
  assert.equal(await reason(start(), 409), "declared");
});

test("an address that redirects to www is read on www", async () => {
  const { e, s } = await fresh({ api: "redirect", wwwApi: product("350") });
  const r = await call(e, "POST", "/watches/shop/draft", start());
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.draft.provider.origin, "https://www.shop.example");
  assert.equal(r.json.draft.trueNow, true);
  assert.ok(s.log.includes("https://www.shop.example/wp-json/wc/store/v1/products?slug=trail-sticker"));
});

test("a shop on the block list is refused, and its watches are not read again", async () => {
  const { e, s } = await fresh({}, { BLOCKED_SHOP_ORIGINS: "https://other.example, https://shop.example" });
  const r = await call(e, "POST", "/watches/shop/draft", start());
  assert.equal(r.status, 403);
  assert.equal(r.json.reason, "blocked");
  assert.equal(s.log.length, 0, "nothing is fetched from a blocked shop");
  // A watch made before the shop asked:
  const before = await fresh();
  const w = (await call(before.e, "POST", "/watches/shop", start())).json.watch;
  await due(before.e, w.id);
  before.e.BLOCKED_SHOP_ORIGINS = SHOP;
  const n = before.s.log.length;
  await runWatches(before.e.DB, before.e, new Date().toISOString());
  assert.equal(before.s.log.length, n, "not fetched");
  const after = await row(before.e, w.id);
  assert.equal(after.status, "withdrawn");
  assert.equal(after.last_error, "blocked");
});

test("create keeps the baseline: already true alerts nothing; false then true alerts exactly once", async () => {
  const { e, s } = await fresh({ api: product("350") });
  const c = await call(e, "POST", "/watches/shop", start());
  assert.equal(c.status, 200, c.text);
  const w = c.json.watch;
  assert.equal(w.source, "woocommerce");
  assert.equal(w.pageUrl, PAGE);
  assert.equal(w.itemName, "Trail & Road Sticker");
  assert.equal(w.describe.title, "shop.example: Trail & Road Sticker, price at or below USD 4.00");
  await due(e, w.id);
  await runWatches(e.DB, e, new Date().toISOString());
  assert.equal((await events(e)).length, 0, "true when it started: no alert");

  const second = await call(e, "POST", "/watches/shop", start({ value: 3 }));
  const w2 = second.json.watch;
  s.api = product("290");
  await due(e, w2.id);
  await runWatches(e.DB, e, new Date().toISOString());
  await due(e, w2.id);
  await runWatches(e.DB, e, new Date().toISOString());
  const evs = (await events(e)).filter((x) => x.watch_id === w2.id);
  assert.equal(evs.length, 1);
  assert.equal(evs[0].observed, 2.9);
});

test("stock: a watch for back in stock alerts when it comes back", async () => {
  const { e, s } = await fresh({ api: product("500", false) });
  const w = (await call(e, "POST", "/watches/shop", start({ field: "in_stock", op: "equals", value: 1 }))).json.watch;
  assert.equal(w.lastMatch, false);
  s.api = product("500", true);
  await due(e, w.id);
  await runWatches(e.DB, e, new Date().toISOString());
  assert.equal((await events(e)).length, 1);
});

test("a product removed, made variable or behind a login later: a failed check, never a value or an alert", async () => {
  const { e, s } = await fresh({ api: product("500") });
  const w = (await call(e, "POST", "/watches/shop", start())).json.watch;
  for (const [api, reason] of [[[], "not_found"], [product("100", true, { type: "variable" }), "price_range"], ["<html>login</html>", "not_readable"], [503, "http_error"]]) {
    s.api = api;
    await due(e, w.id);
    await runWatches(e.DB, e, new Date().toISOString());
    const r = await row(e, w.id);
    assert.equal(r.last_error, reason);
    assert.equal(r.last_value, 5, "the last good value stays");
  }
  assert.equal((await events(e)).length, 0);
  assert.ok((await row(e, w.id)).failures >= 4);
});

test("the same watch twice is one watch, and at most 5 shop watches per workspace", async () => {
  const { e } = await fresh();
  const a = await call(e, "POST", "/watches/shop", start());
  const b = await call(e, "POST", "/watches/shop", start());
  assert.equal(b.json.existing, true);
  assert.equal(b.json.watch.id, a.json.watch.id);
  for (let v = 1; v <= 4; v++) assert.equal((await call(e, "POST", "/watches/shop", start({ value: v + 0.5 }))).status, 200);
  const sixth = await call(e, "POST", "/watches/shop", start({ value: 9 }));
  assert.equal(sixth.status, 429);
  assert.equal(sixth.json.reason, "too_many");
});

test("drafts and creates count against the same daily limits as other watches", async () => {
  const { e } = await fresh({}, { WS_WATCH_DRAFTS_DAY: "2" });
  assert.equal((await call(e, "POST", "/watches/shop/draft", start())).status, 200);
  assert.equal((await call(e, "POST", "/watches/shop", start())).status, 200);
  const third = await call(e, "POST", "/watches/shop/draft", start());
  assert.equal(third.status, 429);
  assert.equal(third.json.reason, "rate_limited");
});

test("the daily declaration recheck leaves shop watches alone", async () => {
  const { e, s } = await fresh();
  const w = (await call(e, "POST", "/watches/shop", start())).json.watch;
  const n = s.log.length;
  assert.equal(await recheckWatchDeclarations(e.DB, e, new Date().toISOString()), 0);
  assert.equal((await row(e, w.id)).status, "active");
  assert.equal(s.log.length, n, "no declaration is read for a shop watch");
});

test("the list shows shop watches with their page and label fields", async () => {
  const { e } = await fresh();
  await call(e, "POST", "/watches/shop", start());
  const list = (await call(e, "GET", "/watches")).json.watches;
  assert.equal(list.length, 1);
  assert.equal(list[0].source, "woocommerce");
  assert.equal(list[0].pageUrl, PAGE);
});

// Review fixes: the shop's currency and decimals are kept, and every alert reads in plain words.
test("a shop watch keeps the shop's currency and decimals, and its alert says the price with them", async () => {
  const { e, s } = await fresh({ api: product("500") });
  const w = (await call(e, "POST", "/watches/shop", start())).json.watch;
  assert.equal(w.currency, "USD");
  assert.equal(w.minorUnit, 2);
  const r = await row(e, w.id);
  assert.equal(r.currency, "USD");
  assert.equal(r.minor_unit, 2);
  s.api = product("350");
  await due(e, w.id);
  await runWatches(e.DB, e, new Date().toISOString());
  const [ev] = await events(e);
  const p = pushPayload(await row(e, w.id), ev);
  assert.equal(p.title, "shop.example: Trail & Road Sticker, price at or below USD 4.00");
  assert.match(p.body, /^Price is now USD 3\.50 \(seen \d\d:\d\d UTC\)\. Not declared by this shop\. No receipt: you finish on the shop's page\.$/);
});

test("a back-in-stock alert names no field code", async () => {
  const { e, s } = await fresh({ api: product("500", false) });
  const w = (await call(e, "POST", "/watches/shop", start({ field: "in_stock", op: "equals", value: 1 }))).json.watch;
  assert.equal(w.describe.title, "shop.example: Trail & Road Sticker, back in stock");
  s.api = product("500", true);
  await due(e, w.id);
  await runWatches(e.DB, e, new Date().toISOString());
  const p = pushPayload(await row(e, w.id), (await events(e))[0]);
  assert.doesNotMatch(p.title + p.body, /in_stock|==/);
  assert.match(p.body, /^In stock \(seen/);
});
