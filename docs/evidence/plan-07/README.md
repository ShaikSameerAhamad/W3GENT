# Plan 7 evidence: Called by others

**Plan:** `docs/superpowers/plans/2026-11-26-w3gent-07-called-by-others.md`
**Branch:** `feat/w3gent-called-by-others`
**Deployed:** 26 Nov 2026:
- the Worker at https://w3gent-api.shaiksameer5861.workers.dev (version `fa279bfc`), with migration `0009_watch_callers.sql` applied and both crons;
- https://w3gent.vercel.app, with W3GENT's bridge now sharing actions;
- Mendwell's site in its documented order: a preview, the smoke test on the preview, then promote. There were no Worker, D1 or record changes. VoltParts didn't change.

## What shipped

**W3GENT can be called, not only call.** Another agentic site's agent can ask W3GENT to watch something for its visitor. The watch is set in W3GENT's own window, after the visitor confirms there.

- **W3GENT's bridge** (`/bridge/bridge-actions.js`) shares two actions:
  - **`list_public_watchable`** is shared with every site. It returns what a provider lets people watch, read only from the provider's own public declaration, through the public route `/api/public/watchable`. That route is SSRF-guarded, limited per IP, and the visitor's browser may cache it for 5 minutes.
  - **`start_watch`** is shared only with the exact origins in the build setting `W3GENT_WATCH_CALLERS`: Mendwell and VoltParts on production. `execute` refuses any other caller too.
- **W3GENT's window** is a top-level W3GENT page, so it has the visitor's own workspace (made there if they have none) and can ask for notification permission in the click.
  - It names the caller, shows the live draft read fresh from the provider, offers "Also alert me in this browser", then "Start watch" or "Cancel".
  - A refusal, the cookie problem, or a lost answer is shown in the window itself until the visitor closes it.
  - The caller's agent gets back only the watch id and a summary, never the workspace, feed URL or push details.
- **Watches started elsewhere:**
  - Starting the same watch twice returns the first one (a paused copy is resumed; a withdrawn one doesn't count).
  - They show "Started from <host>" on the Watches page.
  - They link to the workspace's site and capability records when those exist, or once the provider's capabilities are read.
  - The daily recheck withdraws them when the provider stops declaring the feed.
  - Without a link, the alert points to the provider's own site and to Discover.
- **W3GENT's agents:** when another site calls, `watch_specialist` uses only the two bridge actions and reports only the summary the window returns.
- **Mendwell calls W3GENT:**
  - its network names `https://w3gent.vercel.app/w3gent` as a partner, with the label "W3GENT";
  - its instruction offers "W3GENT can tell you when it's back" for a VoltParts part that's out of stock;
  - its page CSP allows W3GENT's files and bridge.
- **Folded-in minors (Plan 6):**
  - drafts have a daily limit;
  - refused creates use no allowance, while pause, resume and delete count;
  - a no-op pause records nothing;
  - the alert page reads its event by id;
  - an empty condition value is refused, not read as 0.

## Tests (26 Nov, branch head)

| Suite | Result |
|---|---|
| `cd worker && npm test` | 218 / 218 pass |
| `cd web && npm test` | 236 / 236 pass |
| `cd provider-sites && npm test` | 130 / 130 pass, including Cognizant's linking harness |
| `cd web && npx playwright test -c e2e/playwright.config.ts` | 60 / 60 pass |
| `node web/scripts/smoke-live.mjs` (production) | 21 / 21 pass ([smoke-live.txt](smoke-live.txt)) |
| `node provider-sites/scripts/smoke-live.mjs` (production) | 30 / 30 pass ([smoke-providers.txt](smoke-providers.txt)) |
| Cognizant's `check_partner.mjs` | W3GENT can be called from Mendwell's origin, and its bridge loads `bridge-actions.js` ([check-partner-w3gent-from-mendwell.txt](check-partner-w3gent-from-mendwell.txt)); Mendwell can be called from W3GENT's ([check-partner-mendwell-from-w3gent.txt](check-partner-mendwell-from-w3gent.txt)) |

The browser suite's new `called-by.spec.ts` runs a fixture caller site on its own origin, with the real pinned runtime, against W3GENT:
- the consent card, then W3GENT's window, then Start watch, then the caller's chat;
- asking twice gives one watch;
- Cancel starts nothing;
- a provider that declares nothing watchable is refused in W3GENT's window;
- a site that isn't listed isn't offered `start_watch`;
- the stub model's log shows no workspace secret, workspace id, push id or feed URL.

## Production walkthrough (built-in browser, 26 Nov)

1. **In Mendwell's chat:** "Is the VoltParts Pixel 7a screen (SCR-PXL7A-01) in stock?" The consent card named VoltParts. After Allow: "No — … out of stock, with 0 units available."
2. **"Yes please, have W3GENT tell me when it's back in stock."** The consent card named W3GENT (`w3gent.vercel.app`). Its request had only the SKU, the provider, the field and the condition: no name, email or chat text.
3. **After Allow,** W3GENT's network ran in Mendwell's page on the free model. Its watch specialist called `website_start_watch`, and the chat showed "W3GENT will open its own window … Open W3GENT" ([01-mendwell-asks-w3gent-open-window.jpg](01-mendwell-asks-w3gent-open-window.jpg)).
4. **The built-in browser blocks pop-ups that Claude's clicks open,** so W3GENT's window wasn't opened on production. The owner check below covers it.
5. **The same watch, started through W3GENT's route as the window does** (`requestedBy` Mendwell):
   - the draft read the live value, 0, not true now;
   - the watch `wat_6b1bf5ebeb62` linked to this workspace's VoltParts records;
   - the Watches page shows "Started from mendwell-agentic.vercel.app, in W3GENT's own window." and the server's check time ([02-watch-started-from-mendwell.jpg](02-watch-started-from-mendwell.jpg)).

## Review

A fresh whole-branch review (opus) found 1 critical, 6 important and 11 minor issues. The critical issue and all six important ones were fixed, each with a test that failed first:
- the daily recheck now covers watches started elsewhere;
- "already watching" resumes a paused watch and ignores a withdrawn one, and the summary uses the watch's own cadence;
- the public route's browser cache survives the proxy;
- refusals and lost answers show in W3GENT's window;
- reading a provider's capabilities links its unlinked watches;
- Cancel is off while a start is in flight;
- the unit tests no longer race on the generated callers file.

The minor issues are in `docs/superpowers/plans/PRIORITIES.md`. See the [ledger](ledger.md).

## Owner checks

**Start a watch from Mendwell, in your own Chrome:**
1. On https://mendwell-agentic.vercel.app, open the agent and ask whether a VoltParts part that's out of stock is available (SCR-PXL7A-01 was at 0 on 26 Nov). Then ask Mendwell to have W3GENT tell you when it's back.
2. Allow W3GENT on the consent card, then "Open W3GENT". W3GENT's window should:
   - say "The assistant on mendwell-agentic.vercel.app asked W3GENT to watch this for you";
   - show the current stock;
   - offer "Also alert me in this browser".
3. "Start watch" (allow notifications if asked). The window says "Watch started", and Mendwell's chat gets W3GENT's summary with the watch id.
4. Open https://w3gent.vercel.app/app/watches: the watch shows "Started from mendwell-agentic.vercel.app".
5. Optional: add stock in VoltParts `/admin`. Within about five minutes (the cadence) you get one notification, which opens the alert and its recheck.
6. Delete or pause the watch afterwards.
