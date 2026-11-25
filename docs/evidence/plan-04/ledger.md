# SDD ledger — plan: C:/W3GENT/docs/superpowers/plans/2026-11-25-w3gent-04-open-discovery.md

Branch feat/w3gent-discovery cut from main at 53a497c (plan commit acc26e6). Spec: design §7.13 Open discovery.

Pre-flight:
| Producer → Consumer | Produces | Consumes | Found |
|---|---|---|---|
| T1 → T2 | checkSiteFiles(base, networkName) → {ok, checks, networkUrl, manifest} | listing create/recheck | consistent |
| T2 → T3 | GET /index body | index.json route | consistent |
| T2 → T5 | POST/DELETE /sites/:id/list, detail.listing | readiness + site page | consistent |
| T3 → T4 | GET /api/index | OpenIndex | consistent |
| T4 → T7 | order.js shuffleWithSeed | search_index order | consistent; search_index runs in the page, so it can read the same localStorage seed |
| T6 needs runLiveTest(question) | live-test.js change in T6 | compare.js | consistent |
Task 0: complete (design decisions committed d53ebfc)
Task 1: Ruling: safeFetchText now returns headers, so the Plan 3 test comparing its whole result compares ok and text — cost if wrong: none.
Task 1: complete (commits d53ebfc..f6aff5c, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 2663.3745)
Task 2: Ruling: a directory entry on the same base as a listing merges into each listed network of that base (one entry per base and network); directory-only entries derive their network URL from "<name>.network.json", else none — cost if wrong: a directory site with two listed networks shows "in the official directory" on both.
Task 2: Ruling: a hidden listing that passes a later recheck is listed again (failures reset) — the plan said only how listings get hidden — cost if wrong: none; an owner who fixes the site needn't relist.
Task 2: Ruling: the recheck runs on listed and hidden rows (oldest checked first) — cost if wrong: hidden rows use part of the 50-per-day budget.
Task 2: Ruling: the index also reports directoryUnavailable when the official list can't be read, like nandaUnavailable — cost if wrong: none.
Task 2: complete (commits f6aff5c..1ed58a4, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 3887.7464)
Task 3: complete (commits 1ed58a4..131ce4b, tests: bash -c 'cd web && npm test' → ℹ duration_ms 6634.1442)
Task 4: Ruling: the shuffle sorts by a keyed 53-bit hash (cyrb53 of seed + entry key) instead of a SHA-256 Fisher–Yates — same properties (deterministic per seed, input-order independent, different per seed) and synchronous for the UI; it is for order, not security — cost if wrong: none.
Task 4: Ruling: e2e stubs /api/index with page.route (as Plan 2 did for the directory) instead of a stub server — cost if wrong: none.
Task 4: Ruling: importing from the index uses the entry's network URL when known, else its base with a trailing slash; the record's source is "directory" when the entry is in it, else "url" — cost if wrong: a listed-only import is labeled "url".
Task 4: complete (commits 131ce4b..6e0d86d, tests: bash -c 'cd web && node --test tests/order.test.mjs' → ℹ duration_ms 235.3319)
Task 5: Ruling: canList requires exactly what the server requires to list (https, manifest, cors, network_valid, two_agents, owner_verified); grounded and peer_policy are recommended like the live test — the plan said "every item before live_test", which would block sites the server lists (e.g. an information-only agent site) — cost if wrong: a site without a grounded capability can be listed (its entry still shows its facts).
Task 5: Ruling: the full browser suite for Task 5 runs once after Task 6, because the e2e web server would pick up Task 6's edits mid-run — cost if wrong: a Task 5 regression is found one task later.
Task 5: complete (commits 6e0d86d..6660f1d, tests: bash -c 'cd worker && npm test && cd ../web && npm test' → ℹ duration_ms 6879.5377)
Task 6: Ruling: runLiveTest gains replyMax (default 500) as well as question, because Compare keeps answers up to 2000 characters — cost if wrong: none.
Task 6: Ruling: consent approvals stay remembered per origin for the session (spec §5), so Compare doesn't re-ask an origin already approved in this session; the e2e test clears the session's approvals to exercise a decline — cost if wrong: a visitor who approved a site at import isn't asked again before Compare (the card already named the origin).
Task 6: browser suite 33/33 after Tasks 5 and 6 (t6-full.txt).
Task 6: complete (commits 6660f1d..fcb7470, tests: bash -c 'cd worker && npm test && cd ../web && npm test' → ℹ duration_ms 6994.5936)
Task 7: Ruling: Otari is evidenced by the runtime's key detection (a hosted otk_ key switches the router to https://api.otari.ai/api/v1) rather than a provider link, because W3GENT has free AI so the panel hides provider links; the test types a fake local test string and saves nothing — cost if wrong: none.
Task 7: Ruling: search_index reads the visitor's own order seed (order.js copied to public/w3gent/ by the build, like export.js) so the agent never presents a ranking — cost if wrong: none.
Task 7: suites worker 101, web 142, browser 36 (t7-full.txt).
Task 7: complete (commits fcb7470..0b74a4c, tests: bash -c 'cd web && npm test' → ℹ duration_ms 6675.6647)
Final: Ruling: the whole-branch review runs before Task 8's deploy — cost if wrong: none.
Final review: fresh reviewer (opus), 0 critical, 3 important, 17 minor. Verdict: with fixes.
Final: Ruling: re-graded the shared "no-storage" fallback seed to Important — every visitor who blocks storage would see one platform-wide order, breaking the no-ranking promise; the fix is small.
Final: fixed #1 cron over the subrequest budget hides healthy listings — "the recheck stops at a subrequest-limit error without counting it against the site", "the recheck batch size defaults to what a free Worker invocation allows" (6, RECHECK_LIMIT), "a row that throws is logged and the run stops cleanly" RED→GREEN, suites 110/143/36
Final: fixed #2 permanent answers treated as transient — "a 403, 410 or oversized code file means the proof is gone", "a 503 or a timeout keeps a site verified, but not beyond 7 days" (migration 0005 found_at), "safeFetchText reports the HTTP status of an error" RED→GREEN
Final: fixed #3 /index serial, uncached — "the index answers within the proxy timeout when NANDA hangs", "a NANDA response that isn't a list counts as unavailable", "the directory and NANDA are fetched once per hour", index.json s-maxage RED→GREEN
Final: fixed (re-graded) shared fallback seed — "without storage the seed is random for this page" RED→GREEN
Final: also fixed with the same code (minors): NANDA non-array shape → unavailable; a hidden-for-missing-code listing records owner_verified: failed.
Final: Ruling: migration 0005 (not an edit of 0004) adds found_at, because 0004 is already applied in local test databases — cost if wrong: none.
Final: minor (deferred): NANDA flag matches by host, so a sub-path listing inherits its host's flag.
Final: minor (deferred): index.json lists listed-first by created_at; say in Docs that the file's order has no meaning, or sort neutrally.
Final: minor (deferred): directory network URLs are guessed from "<name>.network.json" and published.
Final: minor (deferred): listing can outlast the 8 s proxy timeout on a slow site.
Final: minor (deferred): recheck picks the workspace's verification row by base, not by the listed network.
Final: minor (deferred): hidden listings never expire.
Final: minor (deferred): WS_COMPARE_RUNS_DAY limits only the activity record, not compares; the page ignores its 429.
Final: minor (deferred): Compare can rely on a consent card approved earlier for another purpose (spec-sanctioned); add a note on the page.
Final: minor (deferred): the checklist doesn't flag a HOCON network file the server will refuse.
Final: minor (deferred): test gaps — Shuffle-again asserts only the seed; no pre-deploy test of the Next /index.json route; the listing e2e uses the real /index; compare test says "unchanged" though trimmed.
Task 8: complete (commits 0b74a4c..54d137e, tests: node web/scripts/smoke-live.mjs → all checks passed)
