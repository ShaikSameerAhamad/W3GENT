# SDD ledger — plan: docs/superpowers/plans/2026-12-03-w3gent-d3-event-callbacks.md

Setup: Ruling: branch cut in the main checkout (no worktree), as earlier plans — none.
Pre-flight: T1→T2 declaration.events + watches.callback_url/ref — match. T1→T3 watch_events.callback_* — match. T2→T4 draft.tell/callbackRef — match. T3→T4/T5 key at /events/key and events.pub.pem — match. T3→T5 body keys and headers — match. T5→T6 GET events shape — match.
Task 1: complete (commits ce37c2d..8b33213, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 13059.5022)
Task 2: complete (commits 8b33213..8951837, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 13098.3726)
Task 3: complete (commits 8951837..acb6fa4, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 8045.0113)
Task 4: complete (commits acb6fa4..7a30164, tests: bash -c 'cd web && npm test >/dev/null && npx tsc --noEmit && echo web-green' → web-green)
Task 5: complete (commits 7a30164..e514326, tests: bash -c 'cd provider-sites && npm test >/dev/null && echo provider-green' → provider-green)
Task 3: Ruling: alerts from before a watch had a callback are marked done at insert (and old ones by the migration), so ticking later never sends past alerts — none.
Task 5: Ruling: Mendwell's manifest block and the community example carry the events block too — an existing test requires them to equal the declaration file — cost: Mendwell's manifest hash changes once (Drift Guard asks watchers of Mendwell to review).
Task 6: Ruling: the runtime patch is in the shared script, so VoltParts also announces partner results (nothing listens) — shared files must stay identical — none.
Task 6: Ruling: "Book a repair" opens the assistant with the request written, not sent — the visitor stays in charge — none.
Task 6: complete (commits e514326..b28a84e, tests: bash -c 'cd provider-sites && npm test >/dev/null && echo provider-green' → provider-green)
Final review: fresh opus reviewer, verdict "With fixes": 0 critical, 3 important, 9 minor.
Final: fixed pending alerts following a replaced or re-ticked callback — callbacks.test "an alert waiting to be retried is dropped" RED→GREEN
Final: fixed "Book a repair" not filling the chat — w3gent-followup "writes into the assistant's composer" RED→GREEN
Final: the pinned key (I3) is set at deploy as base64 of the raw key in wrangler.toml, then checked on production
Final: fixed (re-graded) a Stop racing a send — callbacks.test "a Stop that lands just before a send wins" RED→GREEN
Final: fixed (re-graded) a tick silently dropped — start-watch.test "a tick that couldn't be set is said" RED→GREEN
Final: fixed (re-graded) a dismissed offer coming back — w3gent-followup "every offer stays dismissed" RED→GREEN
Final: suites after fixes: worker all green, provider 158/158, web 319/319, called-by+watches e2e 17/17
Final: minor (deferred): a second caller's tick silently stops telling the first; the window doesn't say
Final: minor (deferred): the window shows the box unticked when the caller is already told
Final: minor (deferred): 4xx other than 410 is retried
Final: minor (deferred): a draft or ticked create makes three outbound fetches against a two-fetch allowance
Final: minor (deferred): adding a callback records no activity entry
Final: minor (deferred): patch-runtime doesn't syntax-check action-transport.js
Final: minor (deferred): the capabilities v1 schema gained a key without a version bump
Task 7: Deployed 3 Dec: CALLBACK_SIGNING_JWK secret; migration 0015 (bookmark before: 00000055-00000094-00005136-5803732f873c2d128823b68192f4e866), w3gent-api 7beb7a0a, web; Mendwell migration 0003 (bookmark 00000027-00000000-00005136-0d2e2178d647f3aaca83b160206c8839), Worker ec85e103, site. Smokes pass.
Task 7: Ruling: the signing key was generated twice: the second time to a scratch file so a signed test event could be sent, then the file was deleted; Mendwell pins the second key — cost: the first public key was cached at events.pub.pem for up to an hour.
Task 7: Production: signed test event 204, replay 204 (stored once), altered 401; the offer card shows and "Book a repair" writes into the chat. The test row stays in Mendwell's D1 up to 7 days.
Task 7: Pending, owner-run: tick in W3GENT's window from Mendwell, restock, see the offer (testing guide 17).
