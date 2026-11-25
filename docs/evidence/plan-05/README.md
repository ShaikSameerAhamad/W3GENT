# Plan 5 evidence: Reuse

**Plan:** `docs/superpowers/plans/2026-11-25-w3gent-05-reuse.md`
**Branch:** `feat/w3gent-reuse`
**Deployed:** 25 Nov 2026:
- https://w3gent.vercel.app;
- the Worker at https://w3gent-api.shaiksameer5861.workers.dev (version `5ed22b0d`), with migration `0006_reuse.sql` applied;
- VoltParts and Mendwell (sites only, preview → smoke → promote; no Worker, D1 or record changes);
- the new separate-origin test page, https://w3gent-embed-test.vercel.app (Vercel project `w3gent-embed-test`).

## What shipped

- **The provider decides.** A site publishes `/.well-known/w3gent.json`, following the open schema in `community/schemas/capabilities.v1.schema.json` (Apache-2.0). For each action it says `reuse` (none, read or write) and `embed_origins`.
  - W3GENT's server re-reads the file every time a share is made or an embed opens.
  - An action the file doesn't list isn't reusable. A write is reusable only when declared as a write. `*` hosts are for reads only.
  - With no file, a site's shared reads may be reused anywhere and its writes never.
  - A file that can't be read or isn't valid turns reuse off. W3GENT never falls back to the default when the fetch fails.
- **Capabilities** (`/app/capabilities`, and on each site page).
  - W3GENT reads the actions a site's bridge shares, in the visitor's browser and after consent.
  - Each action shows its effect, its reuse, why, and `verified owner` or `not verified`.
  - The trust card shows the declaration's status.
- **Shares.** Each share has a link, an iframe and the community snippet (`https://w3gent.vercel.app/embed.js`), counts (reported by viewers' browsers) and a preview.
  - The share's owner can pause, resume and revoke it.
  - A verified site owner can pause or revoke anyone's share of their site, and sees it without its link. A pause is lifted only by whoever made it.
- **Embeds** (`/embed/:token`). The middleware sets `frame-ancestors` from the live view, so a host page nobody allowed can't frame the embed. The embed connects only to W3GENT and the provider.
  - **Reads** check the provider's live bridge catalog, then show the provider's data.
  - **Writes** open the provider's own window, which names the page that asked (`requested_from`, only when W3GENT saw the host). The visitor confirms there, and the provider keeps the receipt.
  - **An unknown outcome** offers no retry.
  - **The host page** gets only status words, through a versioned envelope with origin and nonce checks.
  - **A framed embed has no workspace.** A full-page viewer's outcome is kept in their own workspace.
- **W3GENT's agent** has four new actions: `list_capabilities`, `prepare_share` (a draft), and `publish_share` / `revoke_share` (which the runtime asks the user to confirm).
- **Providers (additive).**
  - VoltParts and Mendwell list W3GENT among their write callers and in `allowed_peers`.
  - Each publishes its declaration, mirrored in its manifest. VoltParts also declares its availability feed as watchable, for Plan 6.
  - Each one's window says "for a page on <host>".
- **Folded-in minors:**
  - the `https:` CSP wildcard only on `/app`, with the landing, reports and bridge tightened;
  - snapshot shape checked in the Worker;
  - the import race recorded as an update;
  - `noindex` on reports and embeds;
  - slow server-fetch routes get 25 s;
  - a broken backend body gives `backend_unavailable`;
  - Docs link the specs;
  - matcher escapes fixed;
  - the landing's 360 KB of texture preloads no longer load on every page.

## Tests (25 Nov, branch head)

| Suite | Result |
|---|---|
| `cd worker && npm test` | 149 / 149 pass |
| `cd web && npm test` | 184 / 184 pass |
| `node --test tests/*.test.mjs` (repo) | 6 / 6 pass |
| `cd provider-sites && npm test` | 127 / 127 pass |
| `cd web && npx playwright test -c e2e/playwright.config.ts` | 44 / 44 pass. Includes the separate-origin embed, framing refusal, pause/revoke/withdraw, provider-window confirm and cancel, the unknown outcome, the Capabilities UI, the site-owner panel, and the agent publishing only after confirmation |
| `node web/scripts/smoke-live.mjs` (production) | 17 / 17 pass ([smoke-live.txt](smoke-live.txt)) |
| `node provider-sites/scripts/smoke-live.mjs` (production) | 28 / 28 pass ([smoke-providers.txt](smoke-providers.txt)) |

## Production walkthrough (built-in browser, 25 Nov)

1. **Capabilities → VoltParts → Read capabilities.** After the consent card, its four shared actions were listed with the declaration applied:
   - `get_part_availability`: "Reusable: read, any site", and it also declares a watchable feed;
   - `reserve_part`: "Reusable: write, on https://w3gent-embed-test.vercel.app, https://w3gent.vercel.app";
   - the catalogue and compatibility reads: not reusable ("the provider's declaration doesn't list it").
2. **A read share of `get_part_availability`** for any site, with SKU BAT-PXL7A-01 and quantity 1, opened on `https://w3gent-embed-test.vercel.app/?token=…`. It showed VoltParts' live quote: Pixel 7a replacement battery, ₹1,250, 6 available, "Live data from VoltParts, read from its own site through W3GENT." The host page received the status `loaded`. Screenshots: [01-embed-read-on-test-page.jpg](01-embed-read-on-test-page.jpg), [02-embed-read-live-stock.jpg](02-embed-read-live-stock.jpg).
3. **A write share of `reserve_part`** limited to the test page showed VoltParts' declared description and "Continue at voltparts-agentic.vercel.app", with no `requested_from` field ([03-embed-write-on-test-page.jpg](03-embed-write-on-test-page.jpg)).
   - The browser pane blocks pop-ups that Claude's clicks open, so the provider window was not opened on production. Accordingly, the share's `writeOpened` count stayed 0.
   - The window, confirm and cancel are covered by the browser suite on local copies, and the owner can run the production confirm (see "Owner checks").
4. **Revoking the read share** made the test page show "This capability link was revoked.", and the host received the status `revoked` ([04-embed-revoked.jpg](04-embed-revoked.jpg)).
5. **W3GENT's agent** (free model), asked "Which capabilities from my sites can I reuse as a share or embed?", used the capability specialist and `website_list_capabilities`. It listed the two reusable ones with their hosts and the two that aren't reusable, then offered to publish a share ([05-agent-lists-capabilities.jpg](05-agent-lists-capabilities.jpg)).

Found and fixed on production:
- the first web build failed because Vercel builds `web/` alone; the snippet is now a committed copy kept equal by a test;
- the Overview still said sharing was being built.

## Review

A fresh whole-branch review (opus) found 1 critical issue, 5 important and 10 minor. Every critical and important issue was fixed, each with a test that failed first:
- a declared `reuse: "read"` on a write action no longer makes it reusable;
- `requested_from` comes only from the host W3GENT observed;
- the embed code escapes the provider name;
- there is no retry after an unknown write;
- a share owner's pause sticks;
- the provider's name and description come from its declaration, not the browser.

The minor issues are in `docs/superpowers/plans/PRIORITIES.md`. See the [ledger](ledger.md).

## Owner checks

- **A production write from the test page.** Open a `reserve_part` share on the test page in your own browser, click "Continue at voltparts-agentic.vercel.app", and check that VoltParts' window says "for a page on w3gent-embed-test.vercel.app". Confirming creates a real (demo) reservation; Cancel creates nothing.
