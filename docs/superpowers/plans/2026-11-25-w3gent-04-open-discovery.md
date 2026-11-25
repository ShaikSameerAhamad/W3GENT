# W3GENT Plan 4: Open Discovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** W3GENT keeps one open index of agentic websites that no platform ranks. It holds the official directory plus sites their owners list, cross-referenced with NANDA Index.
- **Neutral order:** results are shuffled for each visitor, with published rules and "why it's here" on every result.
- **Open export:** anyone can take the whole index as `index.json`.
- **List your business:** a business can paste its site, see what is missing, prove ownership and list itself.
- **Compare:** anyone can ask several sites the same question and see the answers side by side.
- **W3GENT's own agent** can search the index.

**Architecture:**
- **The listings table:** a new Worker table, `listings`, holds public entries. A listing exists only after:
  1. the owner's workspace proves control (Plan 3 verification, rechecked at listing time);
  2. a server-side **files check** passes: the Worker reads the manifest and network through `safeFetchText` and checks that they are public, valid, CORS-enabled and structurally sound.
- **Daily cron:** a Cron Trigger rechecks listings daily and hides any that fail.
- **The public index** (`GET /index`) merges the official directory with active listings and marks entries also in NANDA Index (one cached fetch of NANDA's public paged list).
- **Browser side:** ordering, filtering, the readiness checklist and Compare all run in the browser. Compare runs each site's agents locally, after consent, as live tests do.

**Tech Stack:** As Plans 1–3. No new dependencies. A Cloudflare Cron Trigger (`[triggers] crons`) is added to the Worker.

**Spec:** `docs/superpowers/specs/2026-11-23-w3gent-design.md` §7.13 "Open discovery" (amended in Task 0 of this plan with the decisions below). Plan 3 and its ledger (`docs/evidence/plan-03/ledger.md`) define what this builds on. Checklist: `docs/superpowers/plans/PRIORITIES.md`, section "Plan 4".

## Global Constraints

- **Plans 1–3 still hold:** all their Global Constraints apply. The branch is `feat/w3gent-discovery`, cut from `main` at `53a497c`. Commits are authored as `shaiksameer5861@gmail.com`.
- **No ranking:** W3GENT never orders sites by any score.
  - The index order is a seeded shuffle per visitor. The seed is 16 random bytes in `localStorage` key `w3g_order_seed_v1`, and a "Shuffle again" button replaces it.
  - Filters only remove entries; they never reorder.
  - There is no paid placement, ever. Docs say so.
- **Index entry sources** (exact strings): `directory`, `listed`. The NANDA cross-reference is a flag, `nanda: { listed: boolean, domainVerified: boolean }`, not a source: W3GENT never republishes NANDA entries as agentic websites.
- **Files check** (server):
  - It uses `safeFetchText` with `maxBytes` 524288 for the manifest and the network file.
  - It sends `Origin: https://w3gent.vercel.app` and requires the response header `access-control-allow-origin` to be `*` or that origin.
  - Check ids (exact): `https`, `manifest_found`, `manifest_cors`, `manifest_valid`, `network_found`, `network_cors`, `network_valid`, `front_agent`, `two_agents`. Each check is `passed` or `failed` with a short detail.
  - The network file must be JSON (`.json`). For HOCON files the check is `network_valid: failed`, detail "HOCON can't be checked on the server; publish the resolved JSON".
- **Listing rules:**
  - Listing requires verification `verified` at the moment of listing; the Worker re-reads the code file.
  - All files-check ids must pass.
  - One listing per site base and network name. A newer listing from another verified workspace replaces the owner fields, and both workspaces keep their verification.
  - Statuses: `listed`, `hidden` (failed recheck, shown to the owner only), `unlisted` (removed by the owner; row deleted).
- **Recheck:** a cron runs daily at `17 3 * * *`. It rechecks the 50 listings with the oldest `checked_at`.
  - A listing is hidden when verification shows the code gone (a 200 without the code, or a 404) or when the files check fails twice in a row.
  - A transient error (`timeout`, `unreachable`, `http_error`) counts as one failure.
- **`index.json`** at `https://w3gent.vercel.app/index.json`:
  - CORS `*`, `cache-control: public, max-age=300`.
  - Body: `{ version: 1, license: "CC0-1.0", generatedAt, rules: "https://w3gent.vercel.app/app/docs#index-rules", entries: [Entry] }`.
  - `Entry` = `{ name, url, networkUrls: string[], description, sources: ("directory"|"listed")[], ownerVerified: boolean, verifiedAt: string|null, filesCheckedAt: string|null, filesCheck: "passed"|"failed"|null, nanda: { listed, domainVerified } }`.
  - It holds no workspace data, codes or ids.
- **Compare:**
  - 2 to 4 sites from the workspace.
  - One question of at most 500 characters.
  - Sites run one at a time, each after the consent card, each with a 60 s deadline.
  - Nothing is stored except one activity item, `compare.run`, with the count of sites and outcomes (no question text).
- **Limits per workspace per day:** `WS_LISTING_WRITES_DAY` 20, `WS_COMPARE_RUNS_DAY` 30. Compare runs count against the free AI quota as usual.
- **New failure reasons** (exact strings): `not_verified`, `files_check_failed`, `listing_not_found`.

## Review Focus

1. **A listed site whose owner removes the verification code** gets hidden at the next recheck, not shown forever as verified. Tested in Task 2.
2. **A site that redirects its manifest** fails the files check with `manifest_found: failed` ("it redirects"), so it can't be listed. Tested in Task 1.
3. **The same site appears in the directory and is listed** as one entry with both sources. Different network names on the same base are separate entries. Tested in Task 2.
4. **The shuffle** is stable for a visitor across reloads, differs between seeds, and "Shuffle again" changes it. Filters never reorder the remaining entries. Tested in Task 4.
5. **Compare with one site declined** still shows the other answers, and marks the declined one "you chose not to contact it". Tested in Task 6.

---

### Task 0: Record the decisions in the design

**Files:** Modify `docs/superpowers/specs/2026-11-23-w3gent-design.md` §7.13 "Open discovery".

- [ ] **Step 1:** Under "Open discovery", add a dated paragraph (25 Nov) with these decisions:
  - **No ranking:** a per-visitor shuffle with filters.
  - **NANDA:** a cross-reference flag, not a source. Registering needs a NANDA account and a DNS TXT challenge that only the owner can do, so W3GENT publishes a guide.
  - **Files check:** the server-side check, and the daily recheck.
  - **Otari:** already W3GENT's bring-your-own-key router (`byok_router`), with CORS `*` confirmed on 24 Nov.
- [ ] **Step 2: Commit** `docs: design 7.13 open-discovery decisions`.

### Task 1: Server files check and safe-fetch hardening

**Files:**
- Create: `worker/src/site-check.js`, `worker/tests/site-check.test.mjs`
- Modify: `worker/src/safe-fetch.js`, `worker/tests/safe-fetch.test.mjs`

**Interfaces:**
- Consumes: `safeFetchText` (Plan 3).
- Produces:
  - `safeFetchText(url, { …, headers?: object })` now returns `{ ok: true, text, headers }`, where `headers` is the response `Headers`.
  - `checkSiteFiles(base: string, networkName: string, { fetchImpl?, allowLoopback? }) → Promise<{ ok: boolean, checks: Array<{ id, status: "passed"|"failed", detail }>, networkUrl: string, manifest?: object }>`. The checks run in the Global Constraints order, and after the first failure every later check is `failed` with detail "not checked".

- [ ] **Step 1: Write the failing tests.**
  - In `site-check.test.mjs`, stub `fetchImpl`. For the VoltParts fixture JSON in `web/tests/fixtures/voltparts/`, served with `access-control-allow-origin: *`:
    - `a conforming site passes every check`: nine `passed`, in order.
    - `missing CORS fails manifest_cors`.
    - `a redirecting manifest fails manifest_found with "it redirects"`.
    - `an unknown network name fails manifest_valid` (an exact match is required).
    - `a HOCON network file fails network_valid with the HOCON detail`.
    - `a one-agent network fails two_agents`.
    - `a missing front agent fails front_agent`.
    - `the request sends Origin https://w3gent.vercel.app and no cookies`.
  - In `safe-fetch.test.mjs`, add `unsafe_url` for each of `https://[::7f00:1]/`, `https://[64:ff9b::a00:1]/`, `https://[2002:a00:1::]/`, `https://198.18.0.1/`, `https://224.0.0.1/`, `https://240.0.0.1/` and `https://localhost./` (Plan 3 minor). Also add `headers are returned`.
- [ ] **Step 2: Run** `cd worker && node --test tests/site-check.test.mjs tests/safe-fetch.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - In `safe-fetch.js`, add the extra ranges:
    - IPv4-compatible `::a.b.c.d` and `::xxxx:xxxx` forms are parsed to v4 and checked;
    - `64:ff9b::/96` and `2002::/16` are refused (they wrap v4);
    - `198.18/15` and `224/3` are refused;
    - a trailing dot is stripped before the host checks.
  - Then `site-check.js`.
- [ ] **Step 4: Run** the same command, then `npm test` in `worker`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(worker): server-side files check; safe-fetch refuses more wrapped and reserved addresses`.

### Task 2: Public listings, the index and the daily recheck

**Files:**
- Create: `worker/migrations/0004_listings.sql`, `worker/src/listings.js`, `worker/tests/listings.test.mjs`
- Modify:
  - `worker/src/index.js`: routes, plus a `scheduled` export;
  - `worker/src/trust.js`: transient errors keep `verified` (Plan 3 minor), and `verificationFor` is exported for reuse;
  - `worker/src/discovery.js`: `fetchedAt` reflects the cache time (Plan 2 minor), and `nandaIndexDomains()` is exported;
  - `worker/src/sites.js`: removing a site unlists it, and forgetting the workspace unlists all its listings (the owner stays in control);
  - `worker/wrangler.toml`: `[triggers] crons = ["17 3 * * *"]`;
  - `worker/tests/helpers.mjs`: load `0004`.

**Interfaces:**
- Consumes: Task 1 `checkSiteFiles`; Plan 3 `site_verifications`; `parseDirectory`.
- Produces:
  - **Migration:** `listings(id TEXT PRIMARY KEY, base TEXT NOT NULL, network_name TEXT NOT NULL, network_url TEXT NOT NULL, origin TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL, owner_workspace_id TEXT NOT NULL, status TEXT NOT NULL, verified_at TEXT NOT NULL, checked_at TEXT NOT NULL, files_check TEXT NOT NULL, failures INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, UNIQUE(base, network_name))`, with an index on `status`.
  - **Routes:**
    - `POST /sites/:id/list` returns `{ ok: true, listing: { status, checkedAt, checks } }`. It fails with 409 `not_verified` (after re-reading the code file), 422 `files_check_failed` (with `checks`), or 429 `rate_limited`.
    - `DELETE /sites/:id/list` returns `{ ok: true }`, or 404 `listing_not_found`.
    - `GET /sites/:id` adds `listing` (or `null`).
    - Public `GET /index` returns the `index.json` body from Global Constraints, excluding `hidden`. Directory entries are matched to listings by base. `nanda` comes from `nandaIndexDomains()`, a cached (1 h) fetch of `https://api.nandaindex.org/api/v1/index?limit=500` mapped to `{ domain → domainVerified }`; if that fetch fails, every entry gets `nanda: { listed: false, domainVerified: false }` and the body adds `nandaUnavailable: true`.
  - **`scheduled(event, env)`:** runs `recheckListings(db, env, now, { limit: 50 })` with the Global Constraints rules.
  - **The `name` and `description` of a listing** come from the manifest (`brand` or the network name, and the network entry's `description`), capped at 100 and 300 characters.

- [ ] **Step 1: Write the failing tests** in `listings.test.mjs` (stub `globalThis.fetch` per URL):
  - `listing needs a verified owner and a passing files check`: 409 without verification; 422 with a CORS failure, with the `checks` returned; 200 when both pass.
  - `listing rechecks the code file, not only the stored status`: verified earlier, the code file now gone → 409 `not_verified`.
  - `the index merges the directory and listings, one entry per base and network`: a directory entry for the same base appears once, with `sources: ["directory","listed"]`; a second network on the same base is its own entry.
  - `the index holds no workspace data`: no key matching `/workspace|code|secret|owner|id$/` at any depth, except within `networkUrls`.
  - `NANDA is a flag, and its outage is reported`.
  - `the recheck hides a listing whose code is gone, and tolerates one transient failure`: a 404 code file → `hidden`; a timeout once → still `listed` with `failures: 1`; twice → `hidden`.
  - `the owner can unlist; hidden listings are not in the index; removing the site or forgetting the workspace unlists`.
  - `listing writes are limited per day`.
  - In `trust.test.mjs`, add `a transient check error keeps a verified site verified`.
- [ ] **Step 2: Run** `cd worker && node --test tests/listings.test.mjs tests/trust.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the migration, `listings.js`, the routes, `scheduled` and the cron in `wrangler.toml`. Add `"VERIFY_ALLOW_LOOPBACK"` handling to the files check too, for e2e (same env flag).
- [ ] **Step 4: Run** `npm test` in `worker`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(worker): public listings with verified owners, a merged open index and a daily recheck`.

### Task 3: `index.json`, proxy routes and the published rules

**Files:**
- Create: `web/src/app/index.json/route.ts`, `web/tests/index-json.test.mjs`
- Modify: `web/src/server/backend.js` (routes), `web/tests/backend.test.mjs`, `web/src/app/app/docs/page.tsx` (sections `#index-rules` "How the index works" and `#nanda` "Registering in NANDA Index"), `web/scripts/smoke-live.mjs`

**Interfaces:**
- Consumes: Task 2 `GET /index`, `POST|DELETE /sites/:id/list`.
- Produces:
  - Proxy routes: `POST` and `DELETE` on `sites/<id>/list`, and public `GET index`.
  - `GET /index.json` (Next route) calls the backend `index` route with the backend key. It returns the body with `access-control-allow-origin: *`, `content-type: application/json` and `cache-control: public, max-age=300`. When the backend fails, it returns 503 `{ ok: false, reason: "index_unavailable" }`.
  - `indexJsonResponse(upstream: Response) → Response` in `web/src/server/index-json.js`, which is what gets unit-tested.
- **Docs copy** (exact headings, concise text):
  - **"How the index works":** no ranking, the shuffle, the filters, what "listed" requires, the daily recheck, the CC0 export, and no paid placement ever.
  - **"Registering in NANDA Index":** create an account at nandaindex.org, register an organization, prove the domain with NANDA's DNS TXT challenge, and note that W3GENT then shows "also in NANDA Index".

- [ ] **Step 1: Write the failing tests:**
  - `index-json.test.mjs`:
    - `index.json is public, CORS * and cached 5 minutes`;
    - `a backend failure is a 503 index_unavailable`.
  - `backend.test.mjs`: `listing routes need the workspace; index is public`.
- [ ] **Step 2: Run** `cd web && node --test tests/index-json.test.mjs tests/backend.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the route, the helper, the proxy entries and the Docs sections. Add to `smoke-live.mjs` the check `/index.json 200 with CORS * and license CC0-1.0`.
- [ ] **Step 4: Run** `npm test` in `web`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(web): open index.json export and published index rules`.

### Task 4: The open index in Discover

**Files:**
- Create: `web/src/lib/agentic/order.js` (+ `.d.ts`), `web/tests/order.test.mjs`, `web/src/components/app/OpenIndex.tsx`
- Modify:
  - `web/src/app/app/discover/page.tsx`: the open index replaces the plain directory list; NANDA search stays below it;
  - `web/e2e/discover.spec.ts`, `web/e2e/stub-index.mjs` (new): a stub `GET /index` for e2e, served through the local Worker via an `INDEX_STUB` env var.

**Interfaces:**
- Consumes: `GET /api/index` (Task 3), `importSite` (Plan 3).
- Produces:
  - `shuffleWithSeed(entries: T[], seed: string) → T[]`, a deterministic Fisher–Yates using a SHA-256-based PRNG over `seed`, keyed on each entry's `url + networkUrls[0]`. The same seed with the same entries in any input order gives the same output.
  - `applyFilters(entries, { source?: "directory"|"listed", verifiedOnly?: boolean, nandaOnly?: boolean, text?: string }) → entries`, which preserves order. Text matching is case-insensitive on name, description and url.
  - `whyHere(entry) → string[]`, for example `["In the official directory", "Listed by its verified owner (25 Nov 2026)", "Files checked by W3GENT's server 25 Nov 2026", "Also in NANDA Index (domain verified)"]`.
  - `OpenIndex`: the list, with filters, the search box, a "Shuffle again" button, a "why it's here" list per entry, an Import button per entry, a link to the rules, and a "Download index.json" link.

- [ ] **Step 1: Write the failing tests** in `order.test.mjs`:
  - `the same seed gives the same order whatever the input order`;
  - `different seeds give different orders` (over 20 entries, at least one position differs);
  - `filters remove but never reorder`;
  - `whyHere lists every true fact and nothing else`.
- [ ] **Step 2: Run** `node --test tests/order.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** `order.js` and `OpenIndex`, and wire them into Discover. The seed is read or created in `localStorage` `w3g_order_seed_v1`.
- [ ] **Step 4: Write the e2e test** `the open index is shuffled per visitor and filters keep its order`:
  - the stub index has 6 entries;
  - the order is the same after a reload;
  - after "Shuffle again" the order differs, or the seed has changed (assert on `localStorage`);
  - filtering "Listed by owner" keeps the relative order;
  - each entry shows its "why it's here" lines.
- [ ] **Step 5: Run** that test, then the full `discover.spec.ts`. Expected: all pass.
- [ ] **Step 6: Commit** `feat(web): open index in Discover — per-visitor shuffle, filters, why it's here`.

### Task 5: List your business

**Files:**
- Create: `web/src/lib/agentic/readiness.js` (+ `.d.ts`), `web/tests/readiness.test.mjs`, `web/src/app/app/list/page.tsx`
- Modify:
  - `web/src/components/app/AppNav.tsx`: add "List your site" (`/app/list`) after Discover;
  - `web/src/app/app/sites/[id]/page.tsx`: a "Public listing" section with List publicly / Unlist and the check results;
  - `web/src/components/app/importSite.ts`: look up one site with `GET /api/sites?networkUrl=` (Plan 3 minor);
  - `worker/src/sites.js` and its test: support the `?networkUrl=` filter;
  - `web/e2e/discover.spec.ts`.

**Interfaces:**
- Consumes: `inspectSite`, Plan 3 verification, Task 2 `POST|DELETE /sites/:id/list`, the latest saved test.
- Produces:
  - `readiness({ parsed, inspect, verification, latestTest, listing }) → { items: Array<{ id, status: "done"|"todo"|"failed", title, fix }>, canList: boolean }`.
    - Item ids, in order: `https`, `manifest`, `cors`, `network_valid`, `two_agents`, `grounded`, `peer_policy`, `owner_verified`, `live_test`, `listed`.
    - `canList` is true when every item before `live_test` is `done`. The live test is recommended but not required.
    - Each `fix` is one sentence. Fixes for missing files link to Cognizant's agentify-website skill: `https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website`.
  - `/app/list`:
    1. paste an address;
    2. W3GENT imports it after consent (reusing `importSite`), or reuses the workspace's record;
    3. it shows the checklist;
    4. it shows "Prove you run this site" (TrustCard's controls) and "List publicly" when `canList`.

    A site that isn't an agentic site yet shows the agentify link first.
  - On the site page: the listing status (`listed`, `hidden` with its failed checks), the last check time, and Unlist.

- [ ] **Step 1: Write the failing tests** in `readiness.test.mjs`:
  - one test per item, covering done, todo and failed;
  - `canList needs every item before the live test`;
  - `a CORS failure marks cors failed and later items todo`.

  In the worker sites tests: `GET /sites?networkUrl= returns at most that site`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the module, the page, the nav entry, the site-page section and the `?networkUrl=` lookup.
- [ ] **Step 4: Write the e2e test** `a business lists its site after proving ownership`, using `fixture_verified` on port 8801 (the fixture gains `access-control-allow-origin` on every file, which it already sends):
  1. on `/app/list`, paste the address;
  2. the checklist shows `owner_verified` todo;
  3. prove ownership with the PUT helper;
  4. click "List publicly" and see "Listed";
  5. `GET /api/index` includes the entry with `sources` `["listed"]`;
  6. click "Unlist", and the entry is gone.
- [ ] **Step 5: Run** that test, then the full e2e suite. Expected: all pass.
- [ ] **Step 6: Commit** `feat: list your site — readiness checklist, public listing and unlisting`.

### Task 6: Compare across sites

**Files:**
- Create: `web/src/lib/agentic/compare.js` (+ `.d.ts`), `web/tests/compare.test.mjs`, `web/src/app/app/compare/page.tsx`
- Modify:
  - `web/src/lib/agentic/live-test.js`: `runLiveTest` takes an optional `question`, defaulting to `PROBE`;
  - `web/src/components/app/AppNav.tsx`: add "Compare";
  - `worker/src/index.js`: accept the activity kind `compare.run` through a new `POST /activity/compare` route with body `{ sites: number, passed: number }`, limited by `WS_COMPARE_RUNS_DAY`;
  - `web/src/server/backend.js`: the route;
  - `web/e2e/discover.spec.ts`.

**Interfaces:**
- Consumes: `runLiveTest`, `useConsent`, `createBrowserEngine`.
- Produces:
  - `runCompare(sites: { networkUrl, name, origin }[], question: string, { ask, runOne }) → Promise<Array<{ networkUrl, name, outcome: "answered"|"failed"|"declined", answer: string|null, reason: string|null, ms: number }>>`.
    - It runs the sites in order.
    - It asks consent for each origin with the purpose "ask its agents your question in your browser".
    - A decline gives `declined` and the run moves on.
    - `answer` is capped at 2000 characters.
  - `/app/compare`:
    - choose 2–4 workspace sites with checkboxes;
    - a question box (max 500 characters, counter);
    - a "Compare" button;
    - answers side by side in columns (stacked under 640 px), each with its site name, network URL, outcome, time, and the text "Answer from <name>'s own agents, run in your browser".
  - Nothing about the question is stored.

- [ ] **Step 1: Write the failing tests** in `compare.test.mjs`, using a fake `runOne`:
  - `answers come back in the chosen order`;
  - `a declined site is marked declined and the others still run`;
  - `a failed site keeps its reason`;
  - `the question is passed unchanged and answers are capped`;
  - `fewer than 2 or more than 4 sites are refused`.

  In `live-test.test.mjs`: `a custom question replaces the probe`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the module, the page, the nav entry and the activity route. The worker test is `compare activity stores counts only and is limited`.
- [ ] **Step 4: Write the e2e test** `compare asks two sites and shows both answers; a declined one is marked`:
  - import `fixture_good` and `fixture_nested`;
  - compare them;
  - allow the first, decline the second;
  - see "Fixture site reply." in one column and "You chose not to contact it." in the other.
- [ ] **Step 5: Run** that test, then the full e2e suite. Expected: all pass.
- [ ] **Step 6: Commit** `feat(web): compare one question across several sites, side by side`.

### Task 7: W3GENT's agent can search the index; Otari and NANDA evidence

**Files:**
- Modify:
  - `web/public/site-actions.js`: a new read action `search_index`. `list_sites` and `inspect_site` return summaries (Plan 2 minor #12).
  - `web/agent/agent-manifest.template.json`: add `search_index` to `agentTools`.
  - `web/public/w3gent.hocon`: `network_specialist` mentions `website_search_index`.
  - `web/tests/site-actions.test.mjs`, `web/tests/conformance.test.mjs`, `web/e2e/foundation.spec.ts`.
  - `web/src/components/app/TrustCard.tsx`: show "Also in NANDA Index (domain verified by NANDA)", sourced "checked by W3GENT's server", when the index flags the site.

**Interfaces:**
- Consumes: `GET /api/index`.
- Produces:
  - `search_index({ text?: string, source?: "directory"|"listed", limit?: number ≤ 20 })` returns `{ entries: [{ name, url, description, sources, ownerVerified }] }`, in the visitor's shuffled order (the same `order.js`).
  - `list_sites` returns `{ sites: [{ id, networkName, origin, status }] }` with no snapshots.
  - `inspect_site` returns a summary: `{ site: { id, networkName, origin, status, agents: string[], peers: string[], actions: string[] }, lastTest: { outcome, reason } | null }`.

- [ ] **Step 1: Write the failing tests** in `site-actions.test.mjs`:
  - `search_index returns at most 20 entries with only public fields`;
  - `list_sites and inspect_site return summaries without snapshots or steps`;
  - `every action schema passes checkSchema` (existing).

  In `conformance.test.mjs`: the manifest `agentTools` includes `search_index`, and its `llm_router.byok_router` is `https://api.otari.ai/api/v1`.

  In `foundation.spec.ts`:
  - `the AI model settings offer Otari`: open the runtime's settings panel and see "Otari";
  - `the agent finds a site in the open index`: with the stub router rule for `website_search_index`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the action, the summaries, the agent build, the HOCON text, a stub-router rule and the NANDA flag on TrustCard (read from `GET /api/index`, matching on origin).
- [ ] **Step 4: Run** `npm test` in `web`, then the full e2e suite. Expected: all pass.
- [ ] **Step 5: Commit** `feat: W3GENT's agent searches the open index; site tools return summaries; Otari and NANDA shown`.

### Task 8: Deploy and evidence

**Files:**
- Create: `docs/evidence/plan-04/README.md`, `ledger.md`, `smoke-live.txt`, screenshots
- Modify: `TRACK_H_STATUS.md`, `docs/superpowers/plans/PRIORITIES.md`

- [ ] **Step 1:** Run `cd worker && npx wrangler d1 migrations apply w3gent --remote`, then `npx wrangler deploy`. Expected: `0004_listings.sql` applied, and the cron trigger appears in the deploy output.
- [ ] **Step 2:** Run `cd web && npx vercel deploy --prod`, then `node scripts/smoke-live.mjs`. Expected: all pass (15 checks).
- [ ] **Step 3:** On production, in the built-in browser:
  1. Discover shows the open index with directory entries and "why it's here";
  2. `index.json` downloads with license CC0-1.0;
  3. Compare VoltParts and Mendwell with one question, and save a screenshot;
  4. `/app/list` with VoltParts shows the checklist (VoltParts isn't verified by this workspace, so it stops at `owner_verified` todo, which is correct);
  5. the W3GENT agent finds VoltParts with `search_index`.
- [ ] **Step 4:** Write the README and ledger. Tick the Plan 4 items in `PRIORITIES.md` and update `TRACK_H_STATUS.md`. Add owner actions to PRIORITIES "Waiting on the owner":
  - register W3GENT in NANDA Index: a personal org with email verification (a DNS TXT challenge isn't possible on `vercel.app`);
  - list VoltParts and Mendwell publicly (needs the verification file on the provider sites; additive);
  - Otari feedback sentence and account email for Devpost.
- [ ] **Step 5: Commit** `chore: deploy open discovery and record production evidence`.
