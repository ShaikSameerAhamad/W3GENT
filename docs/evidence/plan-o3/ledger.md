# SDD ledger — plan: docs/superpowers/plans/2026-12-03-w3gent-o3-export-kit-call-hook.md

Setup: Ruling: branch cut in the main checkout (no worktree), as Plans 1–O2 were run — cost: none; main was clean.
Pre-flight: T1→T2 hook_keys(report_key, base) consumed by hookReportRoute — match. T1→T6 GET/POST /sites/:id/kit shape consumed by KitPanel — match.
Pre-flight: T2→T6 source "w3gent"|"hook", calls.hook{installed,lastReportAt,droppedToday} consumed by CallersTable — match. T2 dedup for w3gent.vercel.app: row source stays "hook" when the hook reported.
Pre-flight: T3→T5/T6 validate and feed routes consumed by KitPanel — match. T4 hookSource({key,header}) consumed by T5 buildKit and T7 — match.
Pre-flight: T5 buildKit takes {site,caps,key,date,declaration}; header needs the network file hash from site — match.
Task 1: Ruling: the O1 minor about sites.js's files_check comment needs no change — O2's recheck made it true — none.
Task 1: complete (commits 581ebc1..c3afe29, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 8920.9458)
Task 2: Ruling: report entries with the same caller, action and outcome are summed and written as multi-row statements — 50 single writes would pass the free plan's ~50 queries an invocation — none.
Task 2: Ruling: a pause, a drop over a limit and junk entries all answer 204 — the hook ignores answers — none.
Task 2: Ruling: calls.test's new_caller case now uses a non-W3GENT caller: W3GENT is never "a new site" (O2 minor folded in) — none.
Task 2: complete (commits c3afe29..60dd7db, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 6935.0316)
Task 3: complete (commits 60dd7db..28bf493, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 10392.8657)
Task 4: Ruling: the first report goes 2 s after the first call, then at most once a minute and on pagehide — bridge frames are short-lived and a 60 s first wait would lose most reports — cost: one earlier request per page.
Task 4: complete (commits 28bf493..9536fe2, tests: bash -c 'cd web && npm test' → ℹ duration_ms 8024.1906)
Task 5: Ruling: SKILL.md has no per-action "who may call" column — the bridge's catalog (all W3GENT reads) doesn't carry caller origins; the file says the site decides who may call (spec 10.1 deviation) — cost: an owner doesn't see their caller lists in the skill.
Task 5: Ruling: the MCP starter's README says it has no sign-in — a deployed starter is public — none.
Task 5: complete (commits 9536fe2..e514341, tests: bash -c 'cd web && npm test' → ℹ duration_ms 8668.3794)
Task 6: Ruling: the kit's e2e tests were written after the panel (its logic went red→green in unit tests); they passed 4/4 first run — cost: no recorded e2e red step.
Task 7: Ruling: the hook does nothing outside a page (no addEventListener) — the sites' node tests would otherwise send real reports — none. mendwell's bridge CSP already allowed W3GENT. Placeholder keys until deploy.
Task 6: complete (commits e514341..b25e72d, tests: bash -c 'cd web && npm test >/dev/null && npx tsc --noEmit && grep -q "104 passed" ../.superpowers/sdd/2026-12-03-w3gent-o3-export-kit-call-hook/e2e-all.log && echo unit-tsc-e2e104' → unit-tsc-e2e104)
Task 7: complete (commits fa0849e..b25e72d, tests: bash -c 'cd provider-sites && npm test >/dev/null && echo provider-green' → provider-green)
Final review: fresh opus reviewer, verdict "With fixes": 0 critical, 3 important, 14 minor.
Final: fixed a verified owner unable to get the hook from the panel (I1) — o3.spec "a kit made before verifying gets its hook" RED→GREEN
Final: fixed one hook report erasing W3GENT's count (I2) — hook.test "doesn't erase W3GENT's count of the others" RED→GREEN
Final: fixed one site using up every site's hook rows (I3) — hook.test "one site can't use up the other sites' daily rows" RED→GREEN
Final: Ruling: W3GENT's own calls are deduped per day and action by the larger count, not "the hook's if it reported at all" (spec 16.4) — a part install or forged report would erase real counts — cost: if the hook undercounts, W3GENT's number shows.
Final: fixed (re-graded) the hook changing what an action returns, or throwing from judging it (M1, M2) — kit-hook "return value comes back" RED→GREEN
Final: fixed (re-graded) double wrapping counting twice (M3) — kit-hook "wrapping the same registry twice" RED→GREEN
Final: fixed (re-graded) invalid MCP Worker names (M8) — kit.test "Worker name is always one Cloudflare accepts" RED→GREEN
Final: fixed (re-graded) a site with no shared actions couldn't make a kit that says so (M11, Review Focus) — button enabled; kit.test "no shared actions" already covers the file
Final: Ruling: M11's button change has no browser test of its own — a one-attribute change — cost: it could regress unnoticed.
Final: suites after the fix pass: worker 381/381, web 313/313, provider 146/146, e2e 105/105, tsc clean.
Final: minor (deferred): M4 unknown action names and made-up callers are counted; a hook-sourced "new site called you" isn't labelled as reported by the hook
Final: minor (deferred): M5 replacing the only key counts hook_first_report again
Final: minor (deferred): M6 the row caps count totals×2, not index rows or per-report fixed writes
Final: minor (deferred): M7 SKILL.md name/description can carry tags or a reserved slug; Markdown links in third-party descriptions aren't escaped
Final: minor (deferred): M9 MCP starter echoes any protocolVersion and answers batches with 202
Final: minor (deferred): M10 a failed declaration check disables Download until reload
Final: minor (deferred): M12 the public dashboard carries the hook's last report time to the millisecond
Final: minor (deferred): M13 the owner's own runs through W3GENT count as W3GENT calls
Final: minor (deferred): M14 no browser test of the hook inside a real bridge frame
Final: minor (deferred): public dashboard "Through W3GENT and your hook" says "your" to visitors
Task 8: Deployed 3 Dec: migration 0014 (bookmark before: 00000054-0000052e-00005136-abcc89f9cd4b1de68c0abe11fac532bd), w3gent-api 31c66eae, w3gent-ops 10160817, web, both provider sites (twice: verify lines, then keys). Smokes pass.
Task 8: Ruling: the report keys are committed in the provider sites' hook files — they are public by design — none.
Task 8: Ruling: the hook files' header names the network source file's short hash, not the served network hash (generated before this workspace's kit) — cost: Health in that workspace doesn't compare against it (it compares its own kit record).
Task 8: Production: 3 real bridge reads from mendwell-agentic.vercel.app to VoltParts show in Callers as "hook". The kit's w3gent.json validates; no sideways scroll at 375 px. The zip wasn't downloaded in production (covered by e2e).
