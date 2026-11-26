# Plan 7b evidence: WebAgentica interop

**Plan:** `docs/superpowers/plans/2026-11-26-w3gent-07b-webagentica-interop.md`
**Branch:** `feat/w3gent-webagentica`
**Deployed:** 26 Nov 2026:
- the Worker at https://w3gent-api.shaiksameer5861.workers.dev (version `291d4db9`), with migrations `0010_webagentica.sql` and `0011_webagentica_fixes.sql` applied and both crons;
- the secret `INDEX_SIGNING_JWK`, made in the scratchpad with WebCrypto, uploaded with `wrangler secret put` and then deleted, never written to the repo;
- https://w3gent.vercel.app.

## What shipped

**W3GENT becomes the discovery and evaluation layer for WebAgentica packages**, which WebAgentica (MIT Media Lab's Project NANDA and USI, Apache-2.0) lists as future work. W3GENT implements their published format, copies none of their code, and runs no packages.

- **Discover → "Agent packages (WebAgentica)".** Paste a site or package address and allow it on the consent card. W3GENT's server then reads the page's same-origin `<link rel="agent-package">` packages, never following another origin. It does this server-side because publishers such as WebAir send no CORS.
  - **The format,** `agent.pkg` 0.1, is checked exactly:
    - stored ZIP rules and safe paths;
    - every member re-hashed against `integrity.json`, which must be canonical JSON (RFC 8785);
    - the Ed25519 publisher signature over `"Agent Package v0.1 publisher signature" || 0x00 || JCS(integrity)`;
    - the embedded key against its fingerprint.
  - **The card shows:**
    - the status;
    - the publisher, "(as the package says)";
    - the trust words ("The signature proves who signed these exact files, not that the publisher is who it says or that the agent is safe…");
    - what it asks for, its tools and where they connect;
    - its budget limits and model needs;
    - its digest and archive hash;
    - and that W3GENT doesn't run packages.
  - An imported site's trust card points to it neutrally: "Links an agent package · see what W3GENT found on Discover".
- **The signed index.** W3GENT's index of verified packages of publicly listed sites is published at `https://w3gent.vercel.app/index.agents.json`, as an `org.webagents:agent-index-v0` document inside an `org.webagents:signed-document-v0` envelope.
  - **Key:** W3GENT's Ed25519 key is at `/index.agents.pub.pem`, fingerprint `sha256:a14f8986018d38713e3f5ee2c969dfd92ebaba7422c844c949fa79df4709a2ec`.
  - **Versioning:** the published content is stored and served as is, with one content per version. The version grows only when the content changes or the index nears expiry.
  - **Entries:** an entry a WebAgentica reader would refuse is left out, and duplicates are dropped.
  - **Today:** it has 0 entries. No publicly listed site publishes a package yet, and W3GENT lists a site only with its owner's verification.
- **The audit trail.** Every new activity record's hash covers the one before. Activity shows "Chain intact", the head hash, and "Download audit (JSON)". Copy: "It is W3GENT's own record, not a third-party attestation."
- **"At most."** Before a live test or Compare, a line says what the pinned runtime allows: "At most 24 agent calls, 4 partner calls (1 per partner site) and 90 seconds per message". A test reads the numbers from the runtime. The site page adds that W3GENT stops a live test after 60 seconds.
- **Credits:** Docs (`#interop`), the README and NOTICE say W3GENT is independent, not official or partnered, and credit WebAgentica's concepts to them.
- **Folded-in minors (Plan 4):** Docs say the order of `index.json` has no meaning, and guessed directory network URLs carry `networkUrlGuessed: true`.

## Tests (26 Nov, branch head)

| Suite | Result |
|---|---|
| `cd worker && npm test` | 262 / 262 pass |
| `cd web && npm test` | 240 / 240 pass |
| `cd web && npx playwright test -c e2e/playwright.config.ts` | 67 / 67 pass |
| `node web/scripts/smoke-live.mjs` (production) | 23 / 23 pass ([smoke-live.txt](smoke-live.txt)) |
| The signed index, verified with WebAgentica's transcript and the published key | pass ([index-verify.txt](index-verify.txt); copies [index.agents.json](index.agents.json), [index.agents.pub.pem](index.agents.pub.pem)) |

The package tests build their own signed packages with a test-only builder written from the spec (`worker/tests/pkg-helpers.mjs`), so no WebAgentica bytes are committed. The browser suite's fixture site serves a signed package, an unsigned one, and a link to another origin that is never fetched.

## Production walkthrough (built-in browser, 26 Nov)

1. **Discover → Agent packages:** `https://webagents-webair-production.up.railway.app`, then Allow.
   - **Result:** "WebAir Travel Agent 0.8.0 · Verified", "WebAir (fictional demo airline) (as the package says)", signed by `sha256:2e53accec575…`.
   - **Asks for:** 9 permissions: network, model, session memory and compute (required); travel profile, passenger identity, payment method, simulated purchase and memory write (optional).
   - **Tools:** 7, all connecting to its own origin; `simulate-purchase` "changes something".
   - **Budget at most:** 120,000 tokens, 22 remote calls, 3 parallel workers.
   - **Digest:** `b346a474…`, the same as an independent check made from the spec before this plan.

   Screenshot: [01-webair-package-verified.jpg](01-webair-package-verified.jpg).
2. **Activity:** "Chain intact", with its head hash, starting at the first record after the deploy; older records stay as they were ([02-activity-chain-intact.jpg](02-activity-chain-intact.jpg)).
3. **A site page:** the "at most" line above "Run live test" ([03-at-most-line.jpg](03-at-most-line.jpg)).

**Found on production and fixed:** in the app's narrow column (beside the agent panel), the card's two-column lists overflowed. Long ids now wrap, and the lists use two columns only on wide screens.

## Review

A fresh whole-branch review (opus) found 1 critical, 7 important and about 18 minor issues. The critical issue and all seven important ones were fixed, each with a test that failed first; one RED couldn't be shown on the stub database, as the ledger records:
- the public key route was hidden by `*.pem` in `.gitignore`;
- the index could reuse a version for other content under concurrency;
- one bad or duplicate entry could make a reader refuse the whole index;
- summaries could cost too much CPU;
- a transient failure dropped a listed site's rows;
- fetch failures were reported as a bad archive;
- the activity chain lookup was unindexed and verify was unbounded;
- the trust card said "verified" without the trust words.

The minor issues are in `docs/superpowers/plans/PRIORITIES.md`. See the [ledger](ledger.md).

## Owner checks

**Add W3GENT's index in a WebAgentica browser** (optional; it lists packages only once a publicly listed site publishes one):
1. Install the WebAgentica Chrome Agent Browser from `github.com/projnanda/webagentica` (developer mode; see its README).
2. In Settings → Search, add `https://w3gent.vercel.app/index.agents.json`.
3. Pin the key from `https://w3gent.vercel.app/index.agents.pub.pem`, fingerprint `sha256:a14f8986…a2ec`.
4. The index should load with no error. It has 0 entries today.
