# Plan 6 evidence: Watches

**Plan:** `docs/superpowers/plans/2026-11-25-w3gent-06-watches.md`
**Branch:** `feat/w3gent-watches`
**Deployed:** 25–26 Nov 2026:
- https://w3gent.vercel.app;
- the Worker at https://w3gent-api.shaiksameer5861.workers.dev, with migrations `0007_watches.sql` and `0008_watch_fixes.sql` applied, and two Cron Triggers (`17 3 * * *` daily, `* * * * *` every minute);
- secrets `VAPID_PRIVATE_JWK` and `PUSH_STORE_KEY` (made locally with WebCrypto and never written to the repo); the public key `VAPID_PUBLIC_KEY` is in `worker/wrangler.toml`.

VoltParts and Mendwell were not changed: VoltParts already declared its availability feed as watchable in Plan 5.

## What shipped

**An agent that isn't a chatbot.** A watch keeps working while every W3GENT tab is closed. It says once when something changed, and anything that changes something still happens in the provider's own window, after the person confirms.

- **The provider decides what can be watched.** A read action in `/.well-known/w3gent.json` can carry a `watch` block:
  - a feed URL on the provider's own origin;
  - the item key;
  - the numeric safe fields;
  - the cadences allowed;
  - an optional follow-up action.

  The schema `community/schemas/watch-condition.v1.schema.json` (Apache-2.0) gives the condition: one safe field, one of `gt`, `gte`, `equals`, `lte` or `lt`, and a number. The feed URL is never taken from the request.
- **Watches** (`/app/watches`; "Watch this" on Capabilities):
  - A draft previews the feed in the browser after consent. The server then reads it again and records a baseline, so the watch doesn't alert at once for something already true.
  - Each card shows:
    - when it was last checked;
    - the provider's update time;
    - the current value;
    - the cadence;
    - backoff, stale and withdrawn states, in plain words.
  - Pause, resume and delete are on the card.
- **Durable checks.** The Worker's minute cron reads each due feed:
  - once per feed, in parallel, within a parse budget;
  - with backoff of cadence × 2^failures, capped at one hour;
  - with "stale" shown after three cadences without a good read.

  An event is written only on a false→true change. `UNIQUE(watch_id, dedupe_key)` makes retries, a restart or a lost baseline give one event.
- **Web Push** with no third-party service:
  - RFC 8291 `aes128gcm`, checked against the RFC's Appendix A vector;
  - RFC 8292 VAPID ES256;
  - an endpoint allowlist of the browsers' push services;
  - subscriptions stored AES-GCM-encrypted.

  The queue is fair. Events never tried go first, each event backs off on its own, and a claim lease stops two overlapping runs from sending the same alert. A subscription the push service refuses for good is deleted. Turning notifications on, sending a test and turning them off are in Settings.
- **The alert** (`/app/watches/<id>/event/<eid>`):
  1. It shows what W3GENT's server saw, and when.
  2. It rechecks the feed now, in the browser.
  3. Only if the condition is still true does it offer the provider's follow-up action, prefilled. The action opens in the provider's own window.

  The outcome is kept in the workspace. After a confirmed or unknown outcome the alert offers nothing more, and the server refuses a second attempt (409 `already_attempted`).
- **W3GENT's agent** has four new actions (a `watch_specialist`):
  - `list_watches`;
  - `prepare_watch` (a draft);
  - `activate_watch` and `pause_watch`, which the runtime asks the user to confirm.
- **Folded-in minors:**
  - the declaration schema and parser agree on empty names and descriptions and on duplicate `embed_origins`;
  - `buildCsp` defaults to the strict "page" scope;
  - a second unknown-outcome path is tested (on the alert page);
  - hidden listings whose proof is gone are deleted after 30 days.
- **Found on production in Task 9 and fixed:** a browser whose first W3GENT page was Watches or Capabilities (a notification click, a bookmark) was told "Backend unavailable", because those pages didn't create the workspace. `apiJson` now ensures the workspace once and asks again (e2e "a browser whose first W3GENT page is Watches or Capabilities gets a workspace").

Email alerts are deferred: Settings says so and offers no control.

## Tests (26 Nov, branch head)

| Suite | Result |
|---|---|
| `cd worker && npm test` | 199 / 199 pass |
| `cd web && npm test` | 209 / 209 pass |
| `node --test tests/*.test.mjs` (repo) | 6 / 6 pass |
| `cd web && npx playwright test -c e2e/playwright.config.ts` | 51 / 51 pass. Includes a declared-feed watch, a closed tab with real encrypted pushes through a stub push service (one for a change, none on a replay), the alert's recheck and the provider's window (confirm, cancel, unknown, and the lock after a reload), a feed that errors and backs off, and the agent activating only after confirmation |
| `node web/scripts/smoke-live.mjs` (production) | 19 / 19 pass ([smoke-live.txt](smoke-live.txt)) |

## Production walkthrough (built-in browser, 26 Nov, a fresh workspace)

1. **The first page was `/app/watches`.** It created the workspace and said "No watches yet." This is the Task 9 fix: before it, the page said "Backend unavailable".
2. **VoltParts was imported, then Capabilities → Read capabilities.** `get_part_availability` showed "Reusable: read, any site" and "Its provider declares a public feed you can watch. Watch this".
3. **The draft** `BAT-PXL7A-01 stock >= 7`, every minute.
   - The form showed the live item: "Now: stock 6, price 1250, revision 3".
   - Preview said "Not true now (stock is 6)" and that a match offers `reserve_part` in VoltParts' own window, never a reservation.
   - Activating asked "Activate this watch?" first ([01-watch-draft-preview.jpg](01-watch-draft-preview.jpg)).
4. **The Worker's cron checked it** with no action in the page (watch `wat_30eec1211d55`). It was created at 06:57:39 UTC with the baseline read. The minute cron then checked it at 06:59:34 UTC, with these values:
   - value 6, not true;
   - the provider's update time 06:59:34;
   - not stale, 0 failures;
   - next due one minute later.

   The card shows "Last checked by W3GENT's server" and "Provider's update time" ([02-watch-checked-by-cron.jpg](02-watch-checked-by-cron.jpg)). An earlier production watch on 25 Nov showed the same every-minute checks, and `wrangler tail` showed the runs.
5. **W3GENT's agent** (free model) was asked "List my watches and say when each was last checked." It used `website_list_watches` and answered with the watch, active, last checked 06:57:39 UTC (not stale), last value 6, its follow-up `reserve_part`, and no unseen alerts ([03-agent-lists-watches.jpg](03-agent-lists-watches.jpg)).

This watch belongs to the built-in browser's workspace, which has no push subscription. Your Chrome has its own workspace, so the owner check below makes its own watch. VoltParts' stock for BAT-PXL7A-01 was 6, so `stock >= 7` becomes true after adding one unit.

The built-in browser can't grant notification permission, so push delivery and the confirm on production are the owner's check below.

## Review

A fresh whole-branch review (opus) found 0 critical, 6 important and 10 minor issues. One minor issue was re-graded to important: overlapping cron runs could push one event twice. Every important issue was fixed with a test that failed first:
- one workspace's failing pushes no longer hold back others';
- the no-second-attempt lock is enforced by the server;
- the daily declaration recheck rotates through every watched origin;
- a feed is parsed once, within a budget, and feeds are fetched in parallel;
- overlapping runs send an alert once;
- a notification click opens the alert even with other W3GENT tabs open;
- Settings checks the server's list before saying notifications are on.

The deferred minor issues are in `docs/superpowers/plans/PRIORITIES.md`. See the [ledger](ledger.md).

## Owner checks

**Production push and confirm, in your own Chrome:**

1. Open https://w3gent.vercel.app/app/settings → "Turn on notifications" → allow → "Send a test notification". One notification should arrive.
2. On Capabilities, read VoltParts' capabilities. Choose "Watch this" on `get_part_availability`, then watch a part with a condition just above its stock, for example `stock >= <current + 1>`, every minute. Activate it.
3. Close every W3GENT tab.
4. In VoltParts `/admin`, add stock to that part.
5. Within about two minutes, exactly one notification should arrive: "<field> is now <value> … Nothing is reserved; open to recheck and decide."
6. Click it. The alert rechecks ("Still true now"), then click "Continue at voltparts-agentic.vercel.app". In VoltParts' window:
   - **Confirm** creates a real demo reservation, and the alert shows VoltParts' reference;
   - **Cancel** creates nothing.

   Either way, reloading the alert offers no second attempt after a confirm.
7. Delete the watch afterwards (or pause it), and set the stock back in `/admin` if you like.
