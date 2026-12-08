# Watches on Undeclared Shops Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or subagent-driven-development) task by task. Steps use checkbox syntax.

**Goal:** A person watches price or stock on a WooCommerce shop that published no W3GENT file.

**Architecture:** A source adapter turns the shop's public Store API answer into the feed shape the watch engine already reads; the watch row records its source. Alerts open the shop's product page.

**Tech Stack:** Cloudflare Worker + D1, Next.js, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-w3gent-open-and-share-design.md` (Build 3)

## Global Constraints

- Server reads only through `safeFetchText`; feed at most 256 KB; cadence 900 or 3600 seconds; at most 5 shop watches per workspace.
- Copy: "Not declared by this shop" on the draft, card and alert; "No receipt: you finish on the shop's page."
- A shop that publishes `/.well-known/w3gent.json` uses the declared path only.

## Review Focus

- Price in minor units or with 0 or 3 decimals (`currency_minor_unit`): shown and compared correctly.
- Variable product with a price range: refused with a plain message, not a wrong number.
- Product removed or API closed later: watch shows stale, never a false alert.
- Shop answers HTML, a login page or a challenge: "This shop's data can't be read".
- Daily declaration recheck: shop watches are not withdrawn.

---

### Task 1: Check real shops (stop gate, half a day)

- [ ] Request `<shop>/wp-json/wc/store/v1/products?slug=<slug>` on 5 public WooCommerce shops (low volume, GET only). Record status, `prices.price`, `prices.currency_minor_unit`, `prices.price_range`, `is_in_stock` in `docs/evidence/open-3/README.md`.
- [ ] Fewer than 3 usable: **stop and tell the owner.**

### Task 2: Source adapter

**Files:** Create `worker/src/watch-sources.js`; test `worker/tests/watch-sources.test.mjs` with a fixture copied from Task 1 (shop name removed).

**Interfaces (produces):** `parseShopUrl(url) -> {origin, slug} | null` (a `/product/<slug>/` page); `shopFeedUrl({origin, slug}) -> string`; `shopFeed(text) -> {ok:true, feed:string, name, pageUrl, currency} | {ok:false, reason:"not_readable"|"price_range"|"not_found"}`, `feed` being `{"items":[{"slug","price":number,"in_stock":0|1}]}`.

- [ ] Tests: `"4999"` with minor unit 2 gives `49.99`; unit 0 gives `4999`; out of stock gives `in_stock: 0`; price range, empty array and HTML give their reasons.
- [ ] FAIL, implement, PASS, commit.

### Task 3: Create and check

**Files:** `worker/migrations/0019_shop_watches.sql` (`watches.source TEXT NOT NULL DEFAULT 'declared'`, `watches.page_url TEXT`), `worker/src/watches.js`, `worker/src/watch-run.js`, the Worker routes and web proxy allow list (follow how `/watches/external` is registered); test `worker/tests/shop-watches.test.mjs`.

**Interfaces (produces):** `POST /watches/shop/draft` and `POST /watches/shop` with `{url, field:"price"|"in_stock", op, value, cadence}`; responses shaped like the existing draft and create. Errors: `not_a_product_page` 422, `declared` 409, `not_readable` 502, `price_range` 422, `too_many` 429, `blocked` 403.

- [ ] Tests: each error; baseline on create (already true means no alert); false then true gives exactly one event; `recheckWatchDeclarations` leaves `source='woocommerce'` rows; an origin in env `BLOCKED_SHOP_ORIGINS` is refused and its due watches are not fetched; draft and create count against the daily limits like `/watches/draft`.
- [ ] In `runWatches`, convert with `shopFeed` before `indexFeed` for shop rows; a failed conversion is a failed check (stale), never a value. Both recheck queries gain `source='declared'`.
- [ ] FAIL, implement, PASS, commit.

### Task 4: Screens

**Files:** Watches page (`web/src/app/app/watches/`), `web/src/components/app/{WatchComposer,WatchCard,WatchEventAct}.tsx`; e2e `web/e2e/shop-watch.spec.ts` with a fixture shop.

- [ ] E2E: paste a product address, preview shows name, price and the label; start; fixture price drops; the alert says the new value, "No receipt: you finish on the shop's page." and a link to `page_url`.
- [ ] Also add `docs` text in the app's Docs page: how a shop asks to be blocked, and how to publish the file instead.
- [ ] `npm test`, `npm run e2e`, fresh review, `TRACK_H_STATUS.md`, PR. Deploy (Worker migration first) only on the owner's OK.
