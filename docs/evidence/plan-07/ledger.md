# SDD ledger — plan: C:/W3GENT/docs/superpowers/plans/2026-11-26-w3gent-07-called-by-others.md

Branch feat/w3gent-called-by-others cut from main at 95b9aaf (plan commit a749ea1). Spec: design §7.4, §7.12.3–4, §7.8, §7.9, §7.10.

Pre-flight:
| Producer → Consumer | Produces | Consumes | Found |
|---|---|---|---|
| T1 → T2 | /public/watchable, /watches/external(/draft), /watches/:id/events/:eid | proxy routes, bridge actions | consistent |
| T1 → T3 | external draft/start shapes, existing:true | window flow | consistent |
| T1 → T5 | toWatch requestedBy, null ids, single-event route | WatchCard, alert page | consistent |
| T2 → T3 | start_watch execute → StartWatch.start | window module | consistent |
| T2/T3 → T4 | bridge actions + window | agent instructions, e2e | consistent; e2e needs callers env (T2 start-web) |
| T4 → T6 | watch_specialist peer instructions | Mendwell instruction text | consistent |
Task 0: complete (commits a749ea1..6e5fd00, docs only)
Task 1: Ruling: Plan 6's "limits apply" test pinned the old behaviour (a refused too_many_watches create used the daily allowance); the folded minor changes that, so the test now checks that refusals don't count and the second real write is the limit — cost if wrong: none.
Task 1: Ruling: resolveSource also requires the declaration's provider.origin to equal the origin it was read from (a file at A naming B is not_watchable); the plan didn't say — cost if wrong: none.
Task 1: Ruling: drafts and creates share the wdraft allowance (both make two outbound fetches), and the wwatch write allowance is counted only once a create has resolved, so refused tries use only the fetch allowance — cost if wrong: none.
Task 1: complete (commits 6e5fd00..434e8cf, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 2133.9284)
Task 2: Ruling: bridgeCsp already allows 'self' styles and workers (cspFrom's fixed parts), so no CSP change was needed; the new headers test pins it (it passed on first run, as a characterization test) — cost if wrong: none.
Task 2: Ruling: bridge-actions.js keeps its own argument check (startArgs) and the caller check, then loads Task 3's /w3gent/start-watch.js lazily, so the hidden read frame never loads the window code — cost if wrong: none.
Task 2: Ruling: the new proxy routes have no unit test of their own; Task 4's cross-site e2e goes through them — cost if wrong: a typo'd route caught only by e2e.
Task 2: complete (commits 434e8cf..bfa9843, tests: bash -c 'cd web && npm test' → ℹ duration_ms 6222.0276)
Task 3: Ruling: StartWatch.start takes an injectable `push` ({ state, subscribe }, defaulting to push-client.js on `win`) and `host`, so the tests drive push and the cookie sentence without a browser; the plan named only fetchImpl/render/win/holdMs — cost if wrong: none.
Task 3: Ruling: argument checks stay in bridge-actions.js (startArgs, Task 2) rather than being repeated in StartWatch.start — cost if wrong: none; the Worker validates again.
Task 3: Ruling: a refusal on "Start watch" (such as too_many_watches) keeps the form open with the reason, as the providers' window writes do; only a lost answer is final — cost if wrong: none.
Task 3: Ruling: reasons.js gains workspace_limit (it fell back to "Something went wrong."), test-first — cost if wrong: none.
Task 3: complete (commits bfa9843..3f38c55, tests: bash -c 'cd web && npm test' → ℹ duration_ms 6380.8151)
Task 4: Ruling: the not-allowed caller is a new fixture port 8807 ("repairs_other", same files), not otherhost 8804 as the plan said, because 8804 already serves the embed host page — cost if wrong: none.
Task 4: Ruling: the fixture caller has its own same-origin /api/llm/ router forwarding to the stub router, because the pinned runtime treats only a same-origin /api/llm/ router as keyless (llm.js isOwnFreeRouter), plus an llm_config model name; the stub router answers CORS — cost if wrong: none (test-only).
Task 4: Ruling: the fixture server serves .mjs and .css as JavaScript and CSS (the runtime imports generated/*.mjs) — cost if wrong: none (test-only).
Task 4: Ruling: the "Started from <host>" UI assertion moved to Task 5, which builds that line — cost if wrong: none.
Task 4: browser suite 55/55.
Task 4: complete (commits 3f38c55..c104b35, tests: bash -c 'cd web && npm test' → ℹ duration_ms 6710.8021)
Task 5: Ruling: an unknown alert keeps the page's existing copy ("This alert isn't in this browser's workspace. …") rather than the plan's shorter new sentence — cost if wrong: none.
Task 5: browser suite 59/59; eslint src e2e scripts 0 errors (1 earlier warning).
Task 5: complete (commits c104b35..80c1443, tests: bash -c 'cd web && npm test' → ℹ duration_ms 6126.0029)
Task 6: Ruling: Mendwell's CSP on its pages and /bridge also adds https://w3gent.vercel.app to connect-src and frame-src (its runtime fetches W3GENT's manifest, network and links and frames W3GENT's bridge); the plan said only the network file changes, which would have blocked every call — /admin is unchanged — cost if wrong: none; additive.
Task 6: Ruling: the build is `node scripts/build-local.mjs mendwell` (build.mjs must run from the site folder), not `node mendwell/build.mjs` — cost if wrong: none.
Task 6: Ruling: the two new smoke checks are live-only; they fail until Task 7 deploys W3GENT and Mendwell — cost if wrong: none.
Task 6: complete (commits 80c1443..4ae63ed, tests: bash -c 'cd provider-sites && npm test' → ℹ duration_ms 1467.5243)
Final: Ruling: the whole-branch review runs before Task 7's deploy, as in Plans 4–6 — cost if wrong: none.
Final review: fresh reviewer (opus), 1 critical, 6 important, 11 minor. Verdict: with fixes.
Final: fixed Critical #1 the daily recheck skipped watches started elsewhere (JOIN on '' site ids) — "the daily recheck withdraws a watch started elsewhere when the provider stops declaring it" RED→GREEN (LEFT JOIN, the declaration's own network for unlinked watches); "…keeps a watch … while the provider still declares it" guards the other side.
Final: fixed Important #1 "already watching" matched paused and withdrawn watches, and the summary used the requested cadence — "starting a paused watch again resumes it, and the answer has the watch's own cadence", "a withdrawn watch doesn't block starting the same watch again", "the summary uses the watch's own cadence, and a resumed watch says so" RED→GREEN.
Final: fixed Important #2 the proxy stripped the public route's cache — "the being-called routes: public watchable is public and keeps its 5-minute browser cache…" RED→GREEN.
Final: Ruling: the cache is `private, max-age=300` (the visitor's browser only, no shared cache), so the Worker's per-IP limit still counts each network; the Worker now sends the same header — cost if wrong: more D1 writes than a shared cache would cost.
Final: fixed Important #3 a refusal or lost answer was never shown in W3GENT's window — "a refusal before the form is shown in the window, and answered only once it's closed", "the cookie sentence is shown in the window too", "a lost answer stays on screen until the visitor closes it" RED→GREEN; e2e "a provider that declares nothing watchable is refused in W3GENT's own window" (written with the fix, run after it).
Final: fixed Important #4 adding the provider on Discover never linked an unlinked watch — "reading the provider's capabilities links its watches started elsewhere" RED→GREEN (linked only when the declaration names that site's network).
Final: fixed Important #5 Cancel worked while "Start watch" was in flight — "while starting, Cancel does nothing" RED→GREEN (handlers.busy; the view keeps Cancel and Escape off while submitting).
Final: fixed Important #6 two unit test files wrote different callers.js lists in parallel — both now write the production default list; no deterministic RED is possible for a race — cost if wrong: none.
Final: minor (deferred): two windows confirmed within about a second can both create the watch (check and insert are separate statements after two fetches).
Final: minor (deferred): an external start links by origin and action, not by the site's network_url.
Final: minor (deferred): requestedBy isn't checked against the caller list on the server (only same-origin pages can POST).
Final: minor (deferred): startArgs accepts http:// providers on production; the window ensures a workspace before the Worker refuses.
Final: minor (deferred): result shapes add `code` on refusals and `provider: null` on the public route.
Final: minor (deferred): Enter doesn't start the watch (focus starts on the heading).
Final: minor (deferred): list_public_watchable passes the Worker's JSON through instead of picking fields.
Final: minor (deferred): test gaps — "before any window" means before any request; push-before-POST order and concurrent onConfirm aren't asserted; no external item_not_found Worker test; the private-address test checks only non-200.
Final: minor (deferred): spec §7.12.3 says Mendwell's only change is its network file, but its CSP changed too (ledger Task 6); Mendwell's /bridge CSP widening is unnecessary. The spec line is corrected in Task 7's docs.
Final: minor (deferred): the public route has no global daily cap (per IP only).
Final: minor (deferred): a proxy timeout on POST /watches/external reads as a refusal though the watch may exist (idempotency makes a retry safe).
Final: Ruling: declined lines — a workspace made before a cancel (the plan ensures before any form); the runtime's 180 s execute limit (pinned runtime); DNS rebinding (Cloudflare egress, Plan 8 security); prompt injection through declared names (Plan 6 validation, caller instructions); other specialists offered in a caller's page (network design, Plan 8); the Vercel W3GENT_WATCH_CALLERS value (defaults to production, Task 7); the local callers.js (fixed by #6) — cost if wrong: none.
Final: fixes verified — suites worker 218, web 236, provider 130, browser 60/60, eslint src e2e scripts 0 errors.
Task 7: deployed — migration 0009 remote, Worker fa279bfc (both crons), web prod (smoke 21/21), Mendwell preview → smoke → promote (provider smoke 30/30), check_partner both ways OK.
Task 7: Ruling: the production walkthrough stops at Mendwell's "Open W3GENT" prompt (the pane blocks pop-ups Claude opens); the same watch was started through W3GENT's route as the window does, and the window is the owner's check — cost if wrong: a production-only window problem found later by the owner.
Task 7: Ruling: spec §7.12.3 now records Mendwell's CSP change (the review's docs minor), since the evidence must match what shipped — cost if wrong: none.
