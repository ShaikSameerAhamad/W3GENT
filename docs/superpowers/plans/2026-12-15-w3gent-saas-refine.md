# W3GENT SaaS refine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the `/app` frame and every app page to the approved mockup, with every value from a real source, plus the two data additions (Discover tags and categories, Compare feed rows).

**Architecture:** Worker data additions first (one migration, pure helpers, routes). Then pure web helpers in `web/src/lib/app/*.js` (node tests), then a small design-system layer in `web/src/components/ui/`, the new shell, and the pages one by one. Each page keeps its existing data hooks and API calls; old URLs redirect. UI is proven by Playwright e2e against the local Worker.

**Tech Stack:** Next.js 15.5 / React 19.1 / Tailwind 4 (`web/`), Cloudflare Worker + D1 (`worker/`), node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-15-w3gent-saas-refine-design.md` (approved 15 Dec 2026). Visual reference: `docs/mockups/2026-12-15-refine/index.html` (launch config "mockup", http://localhost:4400/docs/mockups/2026-12-15-refine/index.html). Feature checklist: `docs/mockups/2026-12-15-refine/feature-map.md`.

## Global Constraints

- Every value on screen comes from a source in spec §6; if it has none, it is not rendered. No sample, seeded or placeholder values; no "demo" labels on data.
- Every feature in `feature-map.md` stays reachable. Every old route redirects (spec §5.3), keeping query and hash.
- No loading flash: skeletons shaped like the content, held until data arrives; no render-blank-rerender.
- Every page has designed loading (shaped skeleton), empty, error ("Couldn't reach …" with Retry) and offline states; each page task's e2e forces one 500 and asserts the error state and Retry.
- Site icons use the real favicon via the existing icon route (`SiteIcon`), falling back to the coloured letter.
- No explanatory UI text ("this section shows…").
- Sidebar 244 px; top bar 52 px; logo 22 px high, centred; tokens from `web/src/app/globals.css` (`page #050608`, `ember #e8592c`, `good #47c98e`, `warn #e5a93c`); fonts Inter and IBM Plex Mono.
- Icon polygon coordinates unchanged in every SVG variant.
- Run `npm test` from the repo root before each commit; e2e with `npm --prefix web run e2e -- <spec>`.
- Never edit copied runtime files except via `web/agent/patches/`; never commit secrets, `.env*`, `worker/.dev.vars`, `reports/`, `research_notes/`.
- Commit author `shaiksameer5861@gmail.com`; messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Work on branch `feat/saas-refine`.
- Category list, exactly: Shopping, Repair & services, Travel, Health, Finance, Legal, Security, Developer tools, Other.
- Example view label, exactly: "Example · read-only". Build setting: `NEXT_PUBLIC_EXAMPLE_DASHBOARD` (the token only).

## Review Focus

1. A followed (unverified) site opened from the switcher: owner-only pages and controls must not appear, and nothing 403s on screen.
2. `NEXT_PUBLIC_EXAMPLE_DASHBOARD` set but the dashboard turned off (Worker answers not_found): the example entry disappears; no error box on the empty Dashboard.
3. A declaration whose action names are odd (`get`, `x_y_z_1`, 100 actions, a read with `watch` and no others): tags are at most 6, never empty strings, never from descriptions.
4. An old push-notification URL `/app/watches/<id>/event/<eid>?x=1#act` lands on the same alert with query and hash intact.
5. Compare with one picked feed item priced in INR and another in a different currency or with no price: no "Together" line.

Each line has its test in the owning task (Tasks 1, 3, 5, 6, 12).

---

### Task 1: Worker — capability tags and categories on listings

**Files:**
- Create: `worker/migrations/0021_listing_category.sql`, `worker/src/listing-tags.js`, `worker/tests/listing-tags.test.mjs`
- Modify: `worker/src/listings.js` (list, daily recheck, `indexRoute`, `listingsRoute`), `worker/tests/listings.test.mjs`

**Interfaces:**
- Produces: `CATEGORIES: readonly string[]` (the 9 values, in order); `capabilityTags(declaration: { capabilities: Record<string, { actionName: string; effect: string; watch?: object }> } | null): string[]`; route `PUT /sites/:siteId/list/category` body `{ category: string | null }` → `{ ok: true, category }`, 400 `bad_category`, 404 `listing_not_found`; `GET /index` entries gain `category: string | null` and `capabilities: string[]` (listed entries only; directory/NANDA-only entries get `category: null, capabilities: []`). `listingFor` adds `category`.

- [ ] **Step 1: Write failing tests** in `listing-tags.test.mjs`:
  - `capabilityTags` turns `reserve_part` into `"Reserve part"`; a read with `watch` named `part_stock` into `"Live part stock"`; returns at most 6, in declaration order, deduped case-insensitively; skips names that become empty; `null` → `[]`.
  - 100 actions → 6 tags; never includes any `description` text (pass descriptions containing "SECRET" and assert absence).
  In `listings.test.mjs`: listing stores tags from the fetched declaration; recheck refreshes them; a declaration fetch that fails leaves tags unchanged (`[]` on first list); `PUT …/category` with `"Shopping"` saves, `"Food"` → 400 `bad_category`, other workspace → 404; `/index` returns `category` and `capabilities` for listed rows and `null`/`[]` for directory rows.
- [ ] **Step 2: Run** `npm --prefix worker test` — Expected: the new tests FAIL (`capabilityTags` not exported / columns missing).
- [ ] **Step 3: Implement.** Migration: `ALTER TABLE listings ADD COLUMN category TEXT; ALTER TABLE listings ADD COLUMN capabilities TEXT NOT NULL DEFAULT '[]';`. `capabilityTags` in `listing-tags.js` (words = name split on `_`/`-`, first letter capitalised, rest lower; prefix "Live " when `watch` present). In `list` and the recheck, call `fetchDeclaration(site.origin, { allowLoopback })` after the files check passes; on `status === "declared"` store `JSON.stringify(capabilityTags(...))`, otherwise keep the stored value. Category route added to `listingsRoute`.
- [ ] **Step 4: Run** `npm --prefix worker test` — Expected: PASS, whole suite.
- [ ] **Step 5: Commit** `feat(worker): capability tags and owner category on listings`.

### Task 2: Brand — coloured horizontal logo

**Files:**
- Create: `web/public/brand/horizontal-colour-on-dark.svg`, `web/tests/brand-variants.test.mjs`

- [ ] **Step 1: Write failing test:** every `points="…"` sequence in `horizontal-colour-on-dark.svg` equals `horizontal-white.svg`'s, in order; fills are `#FFF3DF` for `left_stroke`, `middle_stroke`, `angular_three`, `#EB4A2C` for `inverted_triangle`, `#FFFFFF` for every `glyph-*`.
- [ ] **Step 2: Run** `npm --prefix web test` — Expected: FAIL (file missing).
- [ ] **Step 3:** Copy `docs/mockups/2026-12-15-refine/assets/horizontal-colour-on-dark.svg` (already made by changing only fills).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(brand): coloured horizontal logo for dark backgrounds`.

### Task 3: Routes and redirects

**Files:**
- Create: `web/src/lib/app/routes.js` (+ `routes.d.ts`), `web/tests/routes.test.mjs`
- Modify: `web/next.config.ts` (spread `LEGACY_REDIRECTS` into `redirects()`), `worker/src/inbox.js`, `worker/src/push.js` and any Worker string building `/app/watches/…` (grep), their tests.

**Interfaces:**
- Produces: `LEGACY_REDIRECTS: { source: string; destination: string; permanent: true }[]`; `waitUrl(id: string): string` → `/app/waits/${id}`; `alertUrl(watchId: string, eventId: string): string` → `/app/waits/${watchId}/alert/${eventId}`.

- [ ] **Step 1: Write failing test** asserting `LEGACY_REDIRECTS` contains exactly: `/app/wait` → `/app/waits/new`; `/app/wait/new` → `/app/waits/new`; `/app/wait/:id` → `/app/waits/:id`; `/app/watches` → `/app/waits`; `/app/watches/:id` → `/app/waits/:id`; `/app/watches/:id/event/:eid` → `/app/waits/:id/alert/:eid`; `/app/trip` → `/app/tour`; `/app/overview` → `/app`; `/app/activity` → `/app/settings?tab=activity`; all `permanent: true`. (`/app/list` and `/app/capabilities` keep their client `MovedTo` pages, because they need the last-opened site.) Worker tests: inbox item `url` and push payload URL use `/app/waits/<id>/alert/<eid>`.
- [ ] **Step 2: Run** `npm test` — Expected: FAIL.
- [ ] **Step 3: Implement** the table and helpers; update Worker URL builders. Next keeps query strings on redirects; the browser keeps the hash.
- [ ] **Step 4: Run** `npm test` — Expected: PASS. Add e2e `web/e2e/refine-routes.spec.ts`: visiting `/app/watches/W/event/E?x=1#act` ends at `/app/waits/W/alert/E?x=1#act` (Review Focus 4).
- [ ] **Step 5: Commit** `feat(web): canonical app routes with permanent redirects`.

### Task 4: Dashboard model

**Files:**
- Create: `web/src/lib/app/dashboard.js` (+ `.d.ts`), `web/tests/dashboard-model.test.mjs`

**Interfaces:**
- Consumes: shapes of `GET /inbox`, `/watches`, `/receipts`, `/sites` (see `web/src/components/app/o2-types.ts`, `watch.ts`).
- Produces: `dashboardModel(input: { inbox, watches, receipts, sites, siteEvents: { siteId, siteName, events }[], lastVisit: string | null, tourDone: boolean, dismissedGetStarted: boolean }): { empty: boolean; counts: { waitsRunning: number; needsYou: number; receipts: number; mySites: number }; callout: InboxAlert | null; since: SinceItem[]; getStarted: { items: { key: 'wait'|'confirm'|'tour'|'site'; done: boolean }[]; show: boolean } }`. `SinceItem = { kind: 'alert'|'receipt'|'site'; title; detail; at; href; isNew: boolean }`.

- [ ] **Step 1: Write failing tests:** `mySites` counts only verified sites; `waitsRunning` only `status==='active'`; `callout` is the newest `inbox.waiting`; `since` merges inbox `latest` with site events, newest first, max 8, `isNew` when `at > lastVisit` (all false when `lastVisit` null); `getStarted.confirm` done when any receipt or any inbox alert with acted state exists; `show` false when all done or dismissed; `empty` true when no watches, no receipts, no sites and no inbox items.
- [ ] **Step 2: Run** `npm --prefix web test` — Expected: FAIL.
- [ ] **Step 3: Implement** (pure; no fetch).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): dashboard model from real records`.

### Task 5: Example owner view source

**Files:**
- Create: `web/src/lib/app/example.js` (+ `.d.ts`), `web/tests/example.test.mjs`
- Modify: `web/src/server/dashboard.js` (export reuse only if needed), `web/.env.example` (add `NEXT_PUBLIC_EXAMPLE_DASHBOARD=`)

**Interfaces:**
- Produces: `exampleToken(env: Record<string,string|undefined>): string | null` (valid only if it matches `/^[A-Za-z0-9_-]{43}$/`); `exampleSite(publicDashboard: object | null): { name; origin; description; health: 'healthy'|'failing'; analytics } | null` (null for `ok:false`). Client route `GET /api/example` (Next route handler) returns the public dashboard JSON for the configured token, cached 60 s, or `{ ok:false }`.

- [ ] **Step 1: Write failing tests:** token validation (43-char ok; 42, spaces, missing → null); `exampleSite` maps a recorded public-dashboard fixture (save one from `fetchPublicDashboard` shape in `web/tests/fixtures/public-dashboard.json`) and returns null for `{ok:false,reason:'not_found'}` (Review Focus 2).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(web): read-only example from a public dashboard`.

### Task 6: Compare feed rows and Discover filters

**Files:**
- Create: `web/src/lib/app/compare-rows.js`, `web/src/lib/app/discover.js` (+ `.d.ts`), `web/tests/compare-rows.test.mjs`, `web/tests/discover-filter.test.mjs`

**Interfaces:**
- Pick fields: `price` comes from the feed item's numeric field named `price` with the declaration's currency; `when` from its ISO date-time field (`time`, `at` or `slot`). Before coding, read VoltParts' and Mendwell's live `/.well-known/w3gent.json` feeds, confirm these names, and note them in the ledger; if they differ, map by the declared names, never by guessing from values.
- Produces: `compareRows(picks: { siteName: string; item: string; fields: { price?: { amount: number; currency: string }; when?: string }; sourceTime: string | null }[]): { price: (string|null)[]; when: (string|null)[]; together: { total: string; doneBy: string } | null }`; `filterIndex(entries, { q: string; category: string | null; source: 'all'|'listed'|'directory'|'nanda' }): { shown: Entry[]; uncategorised: number }`.

- [ ] **Step 1: Write failing tests:** `together` only when exactly two picks both have a price in the same currency and at least one has `when` (₹1,250 + ₹4,550 → "₹5,800"); different currency → null; missing price → null (Review Focus 5); rows are null where the pick lacks the field. `filterIndex` matches `q` on name, description and tags case-insensitively; category filter excludes entries with `category: null`; `uncategorised` counts them.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(web): compare feed rows and discover filters`.

### Task 7: No sample values guard

**Files:**
- Create: `web/tests/no-sample-values.test.mjs`

- [ ] **Step 1: Write the test:** scan `web/src/**/*.{ts,tsx,js}` (not tests) for these literals and fail on any: `₹5,800`, `VP-FAB3CBCB`, `ws_f8255fc4857caf41`, `ws_3c91d0a7e2b45f18`, `188 calls`, `Lorem`, `demo data`, `"demo"` as a visible tag. Allow-list nothing.
- [ ] **Step 2: Run** — Expected: PASS today (if it fails, the hit is a real bug: remove it in this task).
- [ ] **Step 3: Commit** `test(web): guard against sample values in the app`.

### Task 8: Design system primitives

**Files:**
- Create: `web/src/components/ui/` — `Button.tsx`, `Status.tsx` (dot + word: ok/need/warn/wait), `Panel.tsx` (Panel, Rows, Row), `Kpi.tsx` (linked tiles), `Tabs.tsx` (arrow keys, `aria-controls`), `Segmented.tsx`, `Toggle.tsx`, `Callout.tsx`, `Empty.tsx`, `Sheet.tsx` (Esc, focus trap, focus return), `Menu.tsx` (Esc, arrows, focus return), `Toast.tsx`, `RelTime.tsx` ("6 min ago", exact time in `title`), `icons.tsx` additions (lucide-style cog 24 viewBox, stroke 2.1; back; grid)
- Modify: `web/src/app/globals.css` (component tokens: radius 8/10, hover `rgba(255,255,255,.025)`, selected `--color-raised`; `prefers-reduced-motion` disables transitions), `web/src/components/app/Skeleton.tsx` (shape variants: rows, tiles, chart)
- Test: `web/e2e/ui-kit.spec.ts` against a test-only page `web/src/app/app/_kit/page.tsx` rendered only when `process.env.NEXT_PUBLIC_E2E === '1'`

- [ ] **Step 1: Write failing e2e:** Tabs move with ArrowRight/ArrowLeft and set `aria-selected`; Sheet closes on Esc and returns focus to its trigger; Menu closes on Esc; Toggle has `role="switch"` and `aria-checked`; RelTime shows a relative string with an ISO `title`.
- [ ] **Step 2: Run** `npm --prefix web run e2e -- e2e/ui-kit.spec.ts` — FAIL.
- [ ] **Step 3: Implement** to the mockup's CSS (classes `.b`, `.st`, `.pn`, `.kpi`, `.tb`, `.seg`, `.sw-t`, `.callout`, `.empty` in the mockup are the visual spec).
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(web): design system primitives`.

### Task 9: Shell — sidebar, My sites switcher, top bar, mobile

**Files:**
- Create: `web/src/components/shell/Sidebar.tsx`, `web/src/components/shell/MySites.tsx`, `web/src/components/shell/TopBar.tsx` (breadcrumb, Search or ask with the existing CommandPalette, Agent files menu from `AgentFiles.tsx`, bell, Ask agent)
- Modify: `web/src/components/shell/AppShell.tsx` (compose the three; keep AskProvider, CommandPalette, Tutorial, InstallSupport, `side` collapse state), `SiteSwitcher.tsx` (delete after MySites replaces it; move `Row` out of render), `AskPanel.tsx` (W3GENT mark in header, "New chat" in header, readable agent card), `useSites.ts` (expose `example` from Task 5)
- Test: update `web/e2e/workspace-shell.spec.ts`, `header.spec.ts`, `mobile.spec.ts`, `site-nav.ts`

**Interfaces:**
- Consumes: `useSites()` → `{ sites, yours, following, lastSiteId }`; `exampleSite` via `/api/example`.
- Produces: `<Sidebar route={string} />`; `MySites` menu groups "My sites", "Following · public view", "Add your site"; example mode when `yours.length === 0 && example`.

- [ ] **Step 1: Write failing e2e:** sidebar order Dashboard, Inbox, Waits, Receipts / Explore: Discover, Compare, Guided tour / My sites (switcher + Overview, Who's waiting, Callers, Actions & kit, Health) / Help & docs, Settings, identical on `/app`, `/app/inbox` and `/app/s/<id>/callers`; only the current page has `aria-current="page"`; switcher menu shows both groups for a workspace with one verified and one followed site; a followed site's nav hides Actions & kit and owner controls (Review Focus 1); a new workspace with the example token configured shows "VoltParts" with "Example · read-only"; no breadcrumb on single-level pages; logo image is `horizontal-colour-on-dark.svg` at 22 px; at 375 px a bottom bar and More sheet appear and the sheet closes on Esc.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** per spec §5.1. **Step 4: Run** the four specs — PASS.
- [ ] **Step 5: Commit** `feat(web): stable sidebar with My sites, new top bar`.

### Task 10: Dashboard page (both states)

**Files:**
- Modify: `web/src/app/app/page.tsx` (replace FrontDoor with Dashboard), `web/src/app/app/overview/page.tsx` (removed; redirect from Task 3)
- Create: `web/src/components/dashboard/` — `Dashboard.tsx`, `EmptyDashboard.tsx`
- Test: rewrite `web/e2e/dashboard.spec.ts`; adjust `wait.spec.ts` front-door cases

**Interfaces:**
- Consumes: `dashboardModel` (Task 4), `exampleSite` (Task 5), ui primitives (Task 8). `lastVisit` and `tourDone` in `localStorage` keys `w3g:lastDashboardVisit`, `w3g:tourDone`; dismiss in `w3g:getStartedHidden`.

- [ ] **Step 1: Write failing e2e:** new workspace: "Start in one click" with three rows, "See it from the shop's side" (only when example configured), "W3GENT never", empty "Since your last visit"; no element ever shows then disappears (assert the skeleton is replaced once, no redirect). Workspace with a watch and an alert: four counts equal the API's numbers; callout links to the alert; Since list newest first; Get started shows 2 of 4.
- [ ] **Step 2–4:** run FAIL, implement to the mockup, run PASS.
- [ ] **Step 5: Commit** `feat(web): dashboard with a teaching empty state`.

### Task 11: Inbox and Receipts

**Files:** Modify `web/src/app/app/inbox/page.tsx`, `web/src/app/app/receipts/page.tsx`. Test: update `o2.spec.ts` inbox/receipts cases.

- [ ] **Step 1: Failing e2e:** Inbox tabs All / Needs you / Alerts / Receipts with counts from `/inbox`; Not now removes optimistically and restores with a toast on a forced 500; Mark all as seen clears the bell dot. Receipts: filter by source, Check all, Export, evidence row per receipt.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `feat(web): inbox and receipts redesign`.

### Task 12: Waits — list, New wait, detail, alert

**Files:**
- Create: `web/src/app/app/waits/page.tsx`, `waits/new/page.tsx`, `waits/[id]/page.tsx`, `waits/[id]/alert/[eid]/page.tsx`, `web/src/components/wait/SourceDetect.tsx`, `web/src/components/wait/SentenceBuilder.tsx`
- Delete after move: `web/src/app/app/wait/**`, `web/src/app/app/watches/**` (redirected by Task 3), `web/src/components/wait/WaitDoor.tsx` (keep `EXAMPLES` export by moving it to `web/src/lib/app/wait.js`)
- Reuse: `WatchComposer`, `ShopWatchComposer`, `PairComposer`, `WatchCard`, `WatchEventAct`, `Progress`
- Test: update `wait.spec.ts`, `watches.spec.ts`, `shop-watch.spec.ts`, `trip.spec.ts`, `called-by.spec.ts`

**Interfaces:**
- Produces: `detectSource(input: string): Promise<{ kind: 'feed'; provider; items } | { kind: 'woo'; product } | { kind: 'none'; reason: string }>` in `web/src/lib/app/source-detect.js`, calling `/api/public/watchable` then `/api/watches/shop/draft`.

- [ ] **Step 1: Failing tests:** unit for `detectSource` with stubbed fetch (feed, woo, none with reason); e2e: pasting the fixture shop's address shows "publishes live stock · checked every minute"; a WooCommerce fixture product shows the Woo detection and the 15 min/hourly choice; "Now: …" matches `/watches/draft` `current`; the Try chips are built from `EXAMPLES` (no hard-coded numbers); the two-site Try creates a pair; "Tell <site> too" appears only for feed sources that declare `events`; Start lands on `/app/waits/<id>`; detail and alert pages keep every field in the feature map.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `feat(web): waits with one address box and a sentence builder`.

### Task 13: Discover and Compare

**Files:** Modify `web/src/app/app/discover/page.tsx`, `web/src/components/app/OpenIndex.tsx`, `web/src/app/app/compare/page.tsx`. Test: update `discover.spec.ts`, add compare cases to `o4.spec.ts` or new `compare.spec.ts`.

**Interfaces:** Consumes `filterIndex`, `CATEGORIES` (copy the list into `web/src/lib/app/discover.js` and assert equality with the Worker's in a root test `tests/categories.test.mjs`), `compareRows`.

- [ ] **Step 1: Failing tests:** root test that web and Worker category lists are identical; e2e Discover: chips filter, "Uncategorised N" shown, card shows tags from `/index`, no tags on directory-only entries, pairing banner only when both example sites are in the index as listed, pasted site address offers Add with consent and a pasted agent-package link offers the package check; e2e Compare: fewer than two sites → empty state with "Add VoltParts and Mendwell"; answers side by side with real `ms`; picking feed items shows Price/When rows; Together only per `compareRows`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `feat(web): discover with tags and categories, compare with feed rows`.

### Task 14: Tour, Add site, Settings, Docs

**Files:** Create `web/src/app/app/tour/page.tsx` (move `trip` content; set `w3g:tourDone` on the last step), `web/src/app/app/add-site/page.tsx` (from `Onboarding.tsx`); modify `settings/page.tsx` (tabs Workspace, Notifications, AI model, Developer access, Activity record, selected by `?tab=`; fix the hash-selector throw), `docs/page.tsx` (grouped, searchable, Replay the tutorial). Test: update `polish.spec.ts`, `events.spec.ts`, `trip.spec.ts`.

- [ ] **Step 1: Failing e2e:** `/app/settings?tab=activity` opens Activity; `#not a selector` doesn't throw; tour's last step marks Get started done; docs search filters sections.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `feat(web): tour, add site, settings and docs redesign`.

### Task 15: Site pages, read-only example, category control

**Files:** Modify `web/src/app/app/s/[siteId]/{page,waiting/page,callers/page,actions/page,health/page}.tsx`, `web/src/components/site/*`; create `web/src/app/app/example/page.tsx` (+ `example/health/page.tsx`, `example/waiting/page.tsx`) rendering Task 5 data with the "Example · read-only" banner; Health → Listing gets a category select calling `PUT /api/sites/:id/list/category`. Health sections order failing first (closes the O1 minor). Test: update `overview.spec.ts`, `o2.spec.ts`, `o3.spec.ts`, `o5.spec.ts`.

- [ ] **Step 1: Failing e2e:** example pages show only Overview (tiles, chart, callers), Who's waiting counts, Health (files, ownership, listing); no Check again, no setup checklist, no period switch, no Actions & kit; owner Health shows category select and saving updates `/index`; a failing section is first.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `feat(web): site pages redesign and read-only example`.

### Task 16: Finish, proof and records

**Files:** `docs/evidence/plan-refine/README.md` + screenshots; `docs/mockups/2026-12-15-refine/feature-map.md` (final mapping, tick every row against the real app); `TRACK_H_STATUS.md`; `docs/superpowers/plans/PRIORITIES.md` (add the refine entry; close the 4 Dec UI notes and the O1 minors fixed in Tasks 9, 12, 14, 15 with evidence); Docs page section on categories and tags; `community/` index schema if it documents `index.json` fields.

- [ ] **Step 1:** Run `npm test` — Expected: PASS, all three suites. Run `npm --prefix web run e2e` — Expected: PASS.
- [ ] **Step 2:** Accessibility and layout pass with the built-in browser at 1440 and 375 px on every page in both states: contrast AA, keyboard reach, reduced motion; fix anything found (each fix with a test where behaviour changed).
- [ ] **Step 3:** Screenshots into `docs/evidence/plan-refine/`; walk `feature-map.md` row by row and tick each with the page it lives on.
- [ ] **Step 4:** Update records; commit `docs: refine evidence, feature map and status`.
- [ ] **Step 5 (owner, not the builder):** deploy Worker (migration 0021) then web with `NEXT_PUBLIC_EXAMPLE_DASHBOARD` set; owner sets VoltParts → Shopping and Mendwell → Repair & services in Health → Listing.
