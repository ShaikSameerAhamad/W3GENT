# Differentiator 5: watchable-feed standard, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (Native), TDD, one fresh whole-branch review at the end.

**Goal:** JSON Feed support, a public test/make page, a community checker and the `<w3gent-watch>` button.

**Spec:** `docs/superpowers/specs/2026-12-03-w3gent-watchable-standard-design.md`

**Branch:** `feat/w3gent-watchable-standard`

## Global Constraints

- Feed: own origin, CORS `*`, JSON, at most 262144 bytes. JSON Feed: `version` starts `https://jsonfeed.org/version/`; only `id` and `_w3gent` are read.
- Public routes: safe fetch only, per-IP daily limit, never return feed values.
- No migrations, no new dependencies.

## Review Focus

- A JSON Feed item whose `_w3gent` carries its own `id`: the item's `id` wins.
- An existing declaration that is invalid or for another network: Make refuses to merge and says so.
- `/watch` with missing or crafted parameters: a plain refusal, no fetch.
- `/watch` opened and not confirmed: no watch is created.
- A feed with duplicate item keys: the check fails it.

## Tasks

### 1. JSON Feed shape
- Files: `worker/src/watch-core.js` (`feedItems(parsed) -> {items, top} | null`), `worker/src/kit.js` (use it), `web/src/lib/agentic/feed.js` (browser copy), `watch-act.js`, `watch-preview.js`.
- Tests: `worker/tests/jsonfeed.test.mjs`, `web/tests/watch-act.test.mjs` (browser equals Worker on JSON Feed input), `watch-preview.test.mjs`.

### 2. Public check and field lookup
- Files: `worker/src/watchable-check.js`: `checkWatchable(origin, {allowLoopback, fetchImpl}) -> {ok, checks:[{id,pass,label,fix?}]}`; check ids `declaration`, `provider`, `watch`, then per feed `feed`, `cors`, `shape`, `keys`, `numbers`. `feedFields` moves here from kit.js. Routes `GET /public/watchable-check?origin=` and `GET /public/feed-fields?url=` (-> `{ok,items,keys,numericFields,existing: declaration|null}`), limit `IP_WATCHABLE_CHECKS_DAY` (60). `web/src/server/backend.js` allows both (public, slow).
- Tests: `worker/tests/watchable-check.test.mjs`, `web/tests/d5-proxy.test.mjs`.

### 3. Community script
- Files: `community/watchable/` (byte-identical copies of watchable-check.js, declaration.js, safe-fetch.js, watch-core.js plus `cli.mjs`; ruling during execution: copies, not a second implementation), `community/README.md`.
- Test: `tests/watchable-community.test.mjs` (identity and CLI).

### 4. `/watchable` page
- Files: `web/src/app/watchable/page.tsx`, `web/src/lib/app/watchable.js` (`addWatch({existing, name, origin, networkUrl, actionName, feedUrl, itemKey, fields}) -> {ok, declaration} | {ok:false, reason}`, built on `declarationFor`), Docs section.
- Test: `web/tests/watchable.test.mjs`.

### 5. Button and `/watch`
- Files: `community/button/w3gent-watch.js`, served copy `web/public/watch-button.js` (drift test; add to middleware exclusions), `web/src/app/watch/page.tsx`, `web/src/lib/agentic/watch-link.js` (`parseWatchLink(search) -> startArgs-shaped | null`), `worker/src/watches.js` (`requestedBy` optional on external routes; without it `tell` is refused and no callback is looked up).
- Tests: `web/tests/watch-button.test.mjs`, `worker/tests/watch-link.test.mjs`, `web/e2e/o5.spec.ts` (link -> confirm -> one watch; no confirm -> none; test and make flows).

### 6. VoltParts button
- Files: `provider-sites/voltparts/public/w3gent-watch.js` (drift test), `index.html`.

### 7. Review, full tests, deploy, evidence
- Fresh review; `npm test`; e2e; deploy Worker, web, VoltParts; `docs/evidence/plan-d5/`; PRIORITIES, TRACK_H_STATUS; outreach text in `docs/outreach/watchable-message.md`; PR (merge only on the owner's yes).
