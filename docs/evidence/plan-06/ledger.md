# SDD ledger — plan: C:/W3GENT/docs/superpowers/plans/2026-11-25-w3gent-06-watches.md

Branch feat/w3gent-watches cut from main at 519eb2d (plan commit e82fec3). Spec: design §7.8, §7.3, §7.4, §7.5, §7.9.

Pre-flight:
| Producer → Consumer | Produces | Consumes | Found |
|---|---|---|---|
| T1 → T3/T4/T7 | watch-core (parseCondition, evaluate, readFeedItem, nextDue, isStale, dedupeKey, describe) | drafts, cron, browser recheck | consistent; T7 imports the Worker module in tests to prove parity |
| T2 → T4 | sendPush, encryptPayload | push queue | consistent |
| T2 → T3 | migration 0007 (push_subscriptions) | T3 adds watches tables to the same file | consistent: 0007 is applied nowhere until Task 9 |
| T3 → T6/T7/T8 | watches routes, Watch/Event shapes, attempts with watchEventId | UI, event page, agent | consistent |
| T5 → T7 | sw.js url /app/watches/<id>/event/<eid> | event page route | consistent |
Task 0: complete (commits e82fec3..e2b5477, docs only)
Task 1: complete (commits e2b5477..5ed9beb, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 1530.3821)
Task 2: Ruling: the RFC 8291 Appendix A vector is checked twice: a node:crypto receiver (written from the RFC, in tests/push-helpers.mjs) decrypts the RFC's message, and encryptPayload reproduces it byte for byte — cost if wrong: none.
Task 2: Ruling: more than WS_PUSH_SUBS_MAX gives 409 `too_many_subscriptions` (the plan named no reason string); the endpoint hash is keyed with PUSH_STORE_KEY (hashId) so it can't be matched against known endpoints; a browser re-subscribing replaces its row even across workspaces — cost if wrong: none.
Task 2: Ruling: the test push opens /app/watches (the service worker opens only /app/watches/ URLs) — cost if wrong: none.
Task 2: complete (commits 5ed9beb..72d9414, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 1639.8173)
Task 3: Ruling: two reasons the plan didn't list — `feed_unavailable` (502: the feed can't be read or isn't valid when drafting/activating) and `declaration_unavailable` (503: the declaration can't be read right now); an unknown capability is 404 `capability_not_found` (Plan 5's reason) — cost if wrong: none.
Task 3: Ruling: a request body with unknown keys (such as feedUrl) is 400 `invalid_watch`, so a feed URL can never come from the request — cost if wrong: none.
Task 3: Ruling: a `withdrawn` watch can't be resumed (409 `not_watchable`); delete it and watch again once the provider declares the feed — cost if wrong: none.
Task 3: complete (commits 72d9414..8e165bf, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 1679.9516)
Task 4: Ruling: "a crash after the event is written" is tested by a run with PUSH_PER_RUN=0 (event written, nothing pushed) followed by a run that also forgets the baseline: the dedupe key keeps one event and the queue pushes it once; the event and the watch's new state are written in one D1 batch — cost if wrong: none.
Task 4: Ruling: a queued push is marked done when sent, when the workspace has no subscription left, or after an hour of failed retries (the event stays in the app) — the plan didn't say when to stop retrying — cost if wrong: a push lost after an hour of outage.
Task 4: Ruling: hidden listings get a hidden_at column (migration 0007) so "30 days" counts from when they were first hidden; only proof-gone ones expire — cost if wrong: none.
Task 4: Ruling: the daily declaration recheck reads at most 6 origins a day (oldest watches first), within the free plan's subrequests alongside the listing recheck — cost if wrong: with many watched sites, some are rechecked a day later.
Task 4: complete (commits 8e165bf..4b8bf2d, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 1845.6005)
Task 5: Ruling: the proxy-route test (watch-proxy.test.mjs) was written in the same step as the routes, so it never ran red; each route is still covered by its own assertion — cost if wrong: none.
Task 5: Ruling: the service worker opens /app/watches and /app/watches/... only (the test push opens the list) — cost if wrong: none.
Task 5: complete (commits 4b8bf2d..d12c5c6, tests: bash -c 'cd web && npm test' → ℹ duration_ms 6071.8193)
Task 6: Ruling: the e2e import helper waited for any role=alert, and Next's route announcer is one, so a later navigation could cut an import short (a flaky Compare test in the full suite); the wait is now scoped to main — cost if wrong: none.
Task 6: Ruling: the shop catalog for e2e moved to e2e/shop.ts, because importing it from reuse.spec.ts re-registered that file's tests — cost if wrong: none.
Task 6: Ruling: the composer previews the feed in the browser (consent per origin, remembered for the session) and the draft is the server's read; the Watches page lists only capabilities whose basis is declared, effect read, with a watch block — cost if wrong: none.
Task 6: browser suite 45/45 (t6-full.txt).
Task 6: complete (commits d12c5c6..00786e4, tests: bash -c 'cd web && npm test' → ℹ duration_ms 5763.7216)
Task 7: Ruling: the alert page loads its own copy of the runtime's action transport (`?w3g-window`), because the window handler is module-wide and the agent panel on every /app page sets its own two-step prompt; the embed page has no agent panel and keeps the shared copy — cost if wrong: none.
Task 7: Ruling: the e2e makes a watch due by pause+resume (resume sets due_at to now) instead of waiting a minute; "stale after three cadences" stays a Worker unit test, and the e2e checks the backoff fields and the card's error line — cost if wrong: none.
Task 7: Ruling: e2e "closed tab" closes the only page and drives the rest through the context's API, then opens a new page at the push's URL — cost if wrong: none.
Task 7: browser suite 49/49 (t7-full.txt).
Task 7: complete (commits 00786e4..6415acc, tests: bash -c 'cd web && npm test' → ℹ duration_ms 5811.6678)
Task 8: Ruling: list_watches also returns `unread` and each watch's follow-up action, and never feed URLs — cost if wrong: none.
Task 8: browser suite 50/50 (t8-full.txt).
Task 8: complete (commits 6415acc..09df682, tests: bash -c 'cd web && npm test' → ℹ duration_ms 5694.0545)
Final: Ruling: the whole-branch review runs before Task 9's deploy, as in Plans 4–5 — cost if wrong: none.
Final review: fresh reviewer (opus), 0 critical, 6 important, 10 minor. Verdict: with fixes.
Final: Ruling: re-graded Minor #1 (overlapping cron runs can push one event twice) to Important — sequential 8 s feed timeouts can outlast a minute and two runs then send the same queued push, breaking "exactly one notification"; fixed with parallel feed fetches and a push claim — cost if wrong: none.
Final: Ruling: the Task 4 rulings' stated costs were wrong (the reviewer was right): the 6-origin recheck never reached later origins, and the 1-hour give-up let one workspace's failing pushes block everyone's; both are fixed below rather than kept as costs.
Final: Ruling: the new columns go in a new migration 0008 rather than editing 0007, because local e2e databases already applied 0007 — cost if wrong: none.
Final: Ruling: the reviewer's declined lines (email deferral, Task 9, visual design, Playwright trust, Docs prose, cross-workspace re-subscribe, provider CORS, paid-plan scale, other rulings) are each owned by the plan's own constraints, Plan 5, Task 9 or Plan 8 — cost if wrong: none.
Final: fixed Important #1 one workspace's failing pushes blocked everyone's — "a key that isn't a point on the curve is refused when subscribing", "a subscription the push service refuses for good (400/401/403/413) is deleted", "one workspace's failing pushes don't hold back another workspace's alerts" RED→GREEN (keys imported at subscribe; encryption failures and permanent statuses delete the subscription; per-event backoff, never-tried events first; endpoint re-checked at send)
Final: fixed Important #2 the no-second-attempt lock was React-only — "an attempt can't follow a confirmed or unknown one for the same alert, and the watch shows the latest" RED→GREEN, e2e reload in "cancel stores the cancel…" RED (old page)→GREEN
Final: fixed Important #3 the daily recheck never reached origins after the first six — "the daily recheck rotates through every watched origin" RED→GREEN (declaration_checked_at, migration 0008)
Final: fixed Important #4 the minute run parsed a feed per watch and had no budget — "a feed is parsed once for many watches" RED→GREEN; feeds fetched in parallel; WATCH_PARSE_BUDGET_BYTES stops new feeds with stoppedAt cpu_budget
Final: fixed (re-graded) overlapping runs pushed twice — "overlapping runs send a queued alert once" RED→GREEN (push_claim lease)
Final: fixed Important #5 a notification click did nothing with an uncontrolled tab open and navigated other tabs — "a click with only other or uncontrolled W3GENT tabs open opens a new window", "a click focuses a tab already showing that alert", "the service worker takes control of open tabs when it activates" RED→GREEN
Final: fixed Important #6 Settings said On after the server dropped the subscription — "pushState says off when the server no longer has the subscription" RED→GREEN; clearing the workspace unsubscribes first
Final: also fixed with the same code (minors): the endpoint is re-checked at send; run limits ignore empty env values. Suites worker 199, web 209, root 6, browser 50/50.
Final: minor (deferred): one non-transient daily failure (a WAF 403, a redirect) withdraws a watch for good; require two, or let resume re-check.
Final: minor (deferred): POST /watches/draft has no daily limit (two outbound fetches each).
Final: minor (deferred): a second alert for the same watch replaces a still-shown notification silently (no renotify).
Final: minor (deferred): the alert page finds events only among the latest 50.
Final: minor (deferred): an item that vanishes from the feed keeps last_match, so a later restock doesn't alert.
Final: minor (deferred): create uses the daily write allowance before validating; pause/resume/delete don't count; no-op pause/resume record activity; an empty composer value becomes 0.
Final: minor (deferred): expireHiddenListings stops on one malformed files_check.
Final: minor (deferred): test gaps — no e2e registers the real service worker / pushManager.subscribe (unit fakes + owner-run check); the worker stale test's T0 is past regardless.
Task 9: Ruling: VAPID and push-store keys were made in the scratchpad with WebCrypto, set as Worker secrets, and the scratch files deleted; only the public key is committed — cost if wrong: none.
Task 9: Ruling: production found a first-page bug (Watches or Capabilities opened in a browser with no workspace said "Backend unavailable"); apiJson now ensures the workspace once and asks again, with an e2e that failed first — cost if wrong: none.
Task 9: Ruling: push delivery and the provider-window confirm on production are owner-run, because the built-in browser can't grant notifications and blocks pop-ups Claude's clicks open; both are covered locally by the browser suite with real encrypted pushes — cost if wrong: a production-only push failure found later by the owner's check.
