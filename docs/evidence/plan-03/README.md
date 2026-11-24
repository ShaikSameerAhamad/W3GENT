# Plan 3 evidence: Trust

Plan: `docs/superpowers/plans/2026-11-24-w3gent-03-trust.md` · Branch: `feat/w3gent-trust` · Deployed 24 Nov 2026 to https://w3gent.vercel.app and https://w3gent-api.shaiksameer5861.workers.dev.

## What shipped

- **Trust card** on every site page. Each fact is tagged with its source: from its files, seen in this browser, or checked by W3GENT's server. It covers:
  - who operates the site;
  - its actions, MCP servers, coded tools and bridge;
  - its partners and peer policy;
  - which private fields it lets cross;
  - the models it was tested with, and its model hints;
  - its A2A agent card;
  - where its files came from, with their hashes.
- **Ownership proof.** The owner publishes a code at `<site base>/.well-known/w3gent-verify.txt`, and the Worker checks it through an SSRF-guarded fetch. The guard allows HTTPS only, refuses private, loopback and link-local addresses, follows no redirects, and caps the file at 4 KB with an 8 s timeout.
- **What changed before saving.** Re-importing a site whose manifest or network changed shows the exact changes before it's saved. A cosmetic change (formatting only) saves without the review and says so.
- **Conformance report per site.** The seven MVP §6 checks, each one passed, failed, declared but not yet seen, the caller's job, not observable from outside, or not run yet. Nothing unobserved is ever passed.
- **Shareable read-only report links.** Each link can be stopped. It also dies when the site is removed, the workspace is forgotten, or the test ages out. A link carries only structural step fields, never error text or workspace data, and it tells a stranger that the sharer's browser reported the results.
- **Model-compatibility warning** before a live test on a model the site doesn't list (W3GENT's proposed `model_policy` extension).
- **Folded in from the Plan 2 deferred list:**
  - streaming 512 KB cap and a nesting-depth limit;
  - pasted `…/agent-manifest.json` addresses;
  - concurrent imports upsert instead of failing;
  - hop consent names the partner and what it will be asked.
- **Fixed a pre-existing bug (Plan 2):** the `/api` route did not export `DELETE`, so Remove site and remove connection failed with 405 in the browser.

## Tests (24 Nov)

| Suite | Result |
|---|---|
| `cd worker && npm test` | 77 / 77 pass |
| `cd web && npm test` | 115 / 115 pass |
| `cd web && npx playwright test -c e2e/playwright.config.ts` | 30 / 30 pass |
| `node web/scripts/smoke-live.mjs` (production) | 14 / 14 pass ([smoke-live.txt](smoke-live.txt)) |

## Production walkthrough (built-in browser, 24 Nov)

1. I imported `https://voltparts-agentic.vercel.app/parts_supply` after the consent card. The trust card showed:
   - five website actions and the bridge;
   - partner Mendwell, closed peer policy allowing Mendwell;
   - no private fields crossing;
   - its model hint;
   - both file URLs with their hashes.
2. Live test: passed ([live-test-voltparts.jpg](live-test-voltparts.jpg)). Report results:
   - publish passed, run passed, second_origin passed;
   - grounded "declared, not yet seen" (the probe didn't call a tool);
   - private_context "not run yet" (VoltParts called no partner for the probe);
   - key_isolation "the caller's job";
   - failures "not observable from outside".
3. I shared the report and opened the link in a second tab ([shared-report.jpg](shared-report.jpg)). It used "Reported by the sharer's browser" wording and the note that W3GENT's server checked only the owner verification.
4. After Stop sharing, the second tab showed "This report link no longer works."
5. Remove site removed VoltParts from the workspace (`GET /api/sites` → `[]`), which confirms the DELETE fix in production.

## Review

A fresh whole-branch review (most capable model) found 0 critical, 7 important and 14 minor issues.
- All 7 important issues were fixed, each with a test that failed first; see `Final: fixed` in the [ledger](ledger.md).
- The minor issues are listed in `docs/superpowers/plans/PRIORITIES.md`.
