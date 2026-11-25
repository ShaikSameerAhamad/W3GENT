# Plan 4 evidence: Open discovery

**Plan:** `docs/superpowers/plans/2026-11-25-w3gent-04-open-discovery.md`
**Branch:** `feat/w3gent-discovery`
**Deployed:** 25 Nov 2026 to https://w3gent.vercel.app and https://w3gent-api.shaiksameer5861.workers.dev. Migrations `0004_listings.sql` and `0005_found_at.sql` are applied. The daily Cron Trigger runs at `17 3 * * *`.

## What shipped

- **One open index** of agentic websites. It combines the official directory with sites listed by their verified owners, and flags entries that are also in NANDA Index.
- **No ranking.**
  - Each visitor gets their own shuffled order, kept between visits. "Shuffle again" makes a new order.
  - Filters only hide entries.
  - Every entry says why it's there.
  - The rules are in Docs (`#index-rules`). There is no paid placement.
- **Open export.** `https://w3gent.vercel.app/index.json` is public under CC0, with CORS `*`, and is cached by Vercel's CDN.
- **List your site** (`/app/list`).
  - The checklist has one-sentence fixes and links to Cognizant's agentify-website guide.
  - The owner proves control, then lists or unlists the site.
  - Listing needs a verification code that is published at that moment, plus W3GENT's server files check (public, CORS, valid JSON, front agent, two agents).
  - The daily recheck hides a listing whose code is gone. It also hides one whose files fail twice in a row. A real outage keeps a site verified for at most 7 days.
- **Compare** (`/app/compare`).
  - The visitor sends one question to 2–4 sites.
  - Each site is run by its own agents in the visitor's browser, after consent.
  - The answers appear side by side.
  - Nothing about the question is stored.
- **W3GENT's agent** has a new `search_index` action, which returns results in the visitor's own order. Its site tools now return summaries.
- **Otari** is W3GENT's bring-your-own-key router (`byok_router: https://api.otari.ai/api/v1`, CORS `*` checked 24 Nov). A hosted `otk_` key is detected and routed to it.
- **NANDA.** Registration needs the owner's own NANDA account and domain proof, so W3GENT publishes a guide (Docs `#nanda`) and shows "also in NANDA Index".
- **Folded-in minor fixes from Plans 2 and 3:**
  - more address forms refused by the safe fetch;
  - temporary outages no longer un-verify a site;
  - the directory's `fetchedAt` survives caching;
  - import looks up one site instead of downloading all of them;
  - the agent's site tools return summaries.

## Tests (25 Nov)

| Suite | Result |
|---|---|
| `cd worker && npm test` | 110 / 110 pass |
| `cd web && npm test` | 143 / 143 pass |
| `cd web && npx playwright test -c e2e/playwright.config.ts` | 36 / 36 pass |
| `node web/scripts/smoke-live.mjs` (production) | 15 / 15 pass ([smoke-live.txt](smoke-live.txt)) |

## Production walkthrough (built-in browser, 25 Nov)

1. **`/index.json`:** 200 with CORS `*`, license CC0-1.0, 22 entries (all from the official directory so far), `X-Vercel-Cache: HIT`. NANDA and the directory were both reachable. No directory site is in NANDA Index yet.
2. **Discover:** shows the open index in this visitor's shuffled order, each entry with "In the official directory" ([open-index.jpg](open-index.jpg)). A narrow-column layout bug (squeezed descriptions) was found here, fixed and redeployed.
3. **Compare:** VoltParts and Mendwell got "Can you help with a Pixel 7a battery?" ([compare-voltparts-mendwell.jpg](compare-voltparts-mendwell.jpg)).
   - VoltParts: "the Pixel 7a replacement battery is available for ₹1,250 with 6 units in stock" (42 s).
   - Mendwell: "a Google Pixel 7a battery replacement for ₹549 labor, taking about 45 minutes" (31 s).
4. **`/app/list` with VoltParts:** every technical item is done, and the checklist stops at "Its owner proved control: to do". That is correct, because this workspace doesn't run VoltParts.
5. **W3GENT's agent,** asked "Which agentic websites in the open index can explain documents or letters?", called `website_search_index` and answered with Plainly (agentic edition) and its description.

## Review

A fresh whole-branch review found 0 critical issues, 3 important and 17 minor.
- All 3 important issues were fixed, each with a test that failed first:
  - the cron's subrequest budget;
  - only real outages keep a site verified;
  - the index loads its sources in parallel, memoized, with a CDN cache.
- One minor issue, the shared fallback order seed, was upgraded to important and fixed.
- The other minor issues are in `docs/superpowers/plans/PRIORITIES.md`. See the [ledger](ledger.md).
