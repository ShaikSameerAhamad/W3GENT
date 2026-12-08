// A WooCommerce shop's public Store API answer becomes the feed the watch engine already reads.
// The fixture is a real answer (8 Dec 2026) with the shop's name and address replaced.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseShopUrl, shopFeedUrl, shopFeed, shopMoney, shopDescribe } from "../src/watch-sources.js";
import { readFeedItem } from "../src/watch-core.js";

const REAL = JSON.parse(readFileSync(new URL("./fixtures/woo-product.json", import.meta.url), "utf8"));
const answer = (over = {}, prices = {}) => JSON.stringify([{ ...REAL[0], ...over, prices: { ...REAL[0].prices, ...prices } }]);
const items = (r) => JSON.parse(r.feed).items;

test("a product page address gives the shop and the product", () => {
  assert.deepEqual(parseShopUrl("https://shop.example/product/trail-sticker/"), { origin: "https://shop.example", slug: "trail-sticker" });
  assert.deepEqual(parseShopUrl("https://www.shop.example/shop/product/Trail-Sticker?utm=x#top"), { origin: "https://www.shop.example", slug: "trail-sticker" });
  assert.deepEqual(parseShopUrl("  https://shop.example/product/caf%C3%A9-mug  "), { origin: "https://shop.example", slug: "caf%c3%a9-mug" });
  for (const bad of ["https://shop.example/", "https://shop.example/product/", "https://shop.example/category/mugs/", "http://shop.example/product/x/", "ftp://shop.example/product/x", "https://user:pw@shop.example/product/x/", "not a url", "https://shop.example/product/a/b/", "https://127.0.0.1/product/x/", "https://shop.example/product/" + "a".repeat(201)]) {
    assert.equal(parseShopUrl(bad), null, bad);
  }
  assert.deepEqual(parseShopUrl("http://127.0.0.1:8805/product/mug/", { allowLoopback: true }), { origin: "http://127.0.0.1:8805", slug: "mug" });
});

test("the Store API address asks for that one product", () => {
  assert.equal(shopFeedUrl({ origin: "https://shop.example", slug: "trail-sticker" }), "https://shop.example/wp-json/wc/store/v1/products?slug=trail-sticker");
  assert.equal(shopFeedUrl({ origin: "https://shop.example", slug: "caf%c3%a9-mug" }), "https://shop.example/wp-json/wc/store/v1/products?slug=caf%c3%a9-mug");
});

test("a real answer becomes one feed item with the price in the shop's currency", () => {
  const r = shopFeed(JSON.stringify(REAL), "trail-sticker");
  assert.equal(r.ok, true);
  assert.deepEqual(items(r), [{ slug: "trail-sticker", price: 5, in_stock: 1 }]);
  assert.equal(r.name, "Trail & Road Sticker");
  assert.equal(r.pageUrl, "https://shop.example/product/trail-sticker/");
  assert.equal(r.currency, "USD");
  // The engine reads it like any declared feed.
  assert.deepEqual(readFeedItem(r.feed, "slug", "trail-sticker", "price"), { ok: true, value: 5, revision: null, sourceTime: null });
});

test("minor units: 2 decimals, none, and 3", () => {
  assert.equal(items(shopFeed(answer({}, { price: "4999", currency_minor_unit: 2 }), "trail-sticker"))[0].price, 49.99);
  assert.equal(items(shopFeed(answer({}, { price: "4999", currency_minor_unit: 0 }), "trail-sticker"))[0].price, 4999);
  assert.equal(items(shopFeed(answer({}, { price: "12345", currency_minor_unit: 3 }), "trail-sticker"))[0].price, 12.345);
  assert.equal(items(shopFeed(answer({}, { price: "0", currency_minor_unit: 2 }), "trail-sticker"))[0].price, 0);
});

test("out of stock gives in_stock 0", () => {
  assert.equal(items(shopFeed(answer({ is_in_stock: false }), "trail-sticker"))[0].in_stock, 0);
});

test("a product with options at different prices is refused, not given one of its prices", () => {
  assert.deepEqual(shopFeed(answer({ type: "variable" }), "trail-sticker"), { ok: false, reason: "price_range" });
  assert.deepEqual(shopFeed(answer({}, { price_range: { min_amount: "100", max_amount: "900" } }), "trail-sticker"), { ok: false, reason: "price_range" });
  assert.deepEqual(shopFeed(answer({ type: "grouped" }), "trail-sticker"), { ok: false, reason: "price_range" });
});

test("no product, another product, HTML, a login page or a wrong shape: never a value", () => {
  assert.deepEqual(shopFeed("[]", "trail-sticker"), { ok: false, reason: "not_found" });
  // A shop that ignores ?slug= and lists its products: the wrong one is never read.
  assert.deepEqual(shopFeed(answer({ slug: "other-thing" }), "trail-sticker"), { ok: false, reason: "not_found" });
  for (const text of ["<!doctype html><html><body>Log in</body></html>", "", "{\"code\":\"rest_no_route\"}", "null", "[1]", answer({}, { price: "4.99" }), answer({}, { price: "abc" }), answer({}, { currency_minor_unit: 9 }), answer({ is_in_stock: "yes" }), JSON.stringify([{ ...REAL[0], prices: null }])]) {
    assert.deepEqual(shopFeed(text, "trail-sticker"), { ok: false, reason: "not_readable" }, text.slice(0, 60));
  }
});

test("a page address on another site is replaced by the shop's own product address", () => {
  const r = shopFeed(answer({ permalink: "https://evil.example/product/trail-sticker/" }), "trail-sticker", "https://shop.example");
  assert.equal(r.pageUrl, "https://shop.example/product/trail-sticker/");
  assert.equal(shopFeed(answer({ name: "<b>Mug</b> &#8211; blue" }), "trail-sticker").name, "Mug – blue");
});

// Review fixes: backorder, and prices shown with their currency and decimals.
test("a product only on backorder isn't in stock", () => {
  assert.equal(items(shopFeed(answer({ is_in_stock: true, is_on_backorder: true }), "trail-sticker"))[0].in_stock, 0);
  assert.equal(items(shopFeed(answer({ is_in_stock: true, is_on_backorder: false }), "trail-sticker"))[0].in_stock, 1);
});

test("the answer says how many decimals the shop's prices have", () => {
  assert.equal(shopFeed(answer(), "trail-sticker").unit, 2);
  assert.equal(shopFeed(answer({}, { currency_minor_unit: 0 }), "trail-sticker").unit, 0);
});

test("a price reads with its currency and every decimal", () => {
  assert.equal(shopMoney(19.5, "GBP", 2), "GBP 19.50");
  assert.equal(shopMoney(4999, "JPY", 0), "JPY 4999");
  assert.equal(shopMoney(12.3, "KWD", 3), "KWD 12.300");
  assert.equal(shopMoney(19.5, null, 2), "19.50");
  assert.equal(shopMoney(19.5, null, null), "19.5");
});

test("a shop watch is described in plain words, never field codes", () => {
  const base = { providerName: "shop.example", itemName: "Trail & Road Sticker", currency: "USD", unit: 2 };
  assert.deepEqual(shopDescribe({ ...base, field: "price", op: "lte", value: 4 }), { title: "shop.example: Trail & Road Sticker, price at or below USD 4.00", condition: "price at or below USD 4.00" });
  assert.equal(shopDescribe({ ...base, field: "in_stock", op: "equals", value: 1 }).title, "shop.example: Trail & Road Sticker, back in stock");
  assert.equal(shopDescribe({ ...base, field: "in_stock", op: "equals", value: 0 }).condition, "out of stock");
});
