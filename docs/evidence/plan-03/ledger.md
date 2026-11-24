# SDD ledger — plan: C:/W3GENT/docs/superpowers/plans/2026-11-24-w3gent-03-trust.md

Branch feat/w3gent-trust cut from feat/w3gent-discover at cb2062a. Spec: docs/superpowers/specs/2026-11-23-w3gent-design.md (7.6 amended, 7.7, 7.13).

Pre-flight:
| Producer → Consumer | Produces | Consumes | Found |
|---|---|---|---|
| T1 → T2 | Snapshot privateFields/codedTools/modelPolicy/sources/agentCard | diffSnapshots ignores sources/agentCard/modelHints | consistent |
| T1 → T4 | Snapshot fields, modelPolicy | conformanceReport, modelFit, TrustCard | consistent |
| T3 → T4 | GET /sites/:id verification {status,code,url,checkedAt,verifiedAt,lastReason} | TrustCard verification prop | consistent |
| T3 → T5 | report_shares table (0003) | reports.js | consistent |
| T4 → T5 | TrustCard, ConformanceReport, conformanceReport | report page | T5 needs TrustCard without verify controls: onVerify/onCheck optional — consistent |
| T4 → T6 | modelFit | site page dialog | consistent |

Ruling: fold PRIORITIES.md minors into the tasks that touch the same code — #5 stream-limit and #6 deep nesting into Task 1 (inspect.js); #13 pasted …/agent-manifest.json into Task 2 (url.js/importSite); #8 ON CONFLICT import into Task 3 (sites.js); #10 hop consent detail into Task 6 (live test consent) — owner asked that nothing be skipped — cost if wrong: slightly larger tasks.
Task 1: Ruling: the optional agent-card fetch is a third request on every import, so the Plan 2 tests counting requests now expect it — it reuses the already-approved origin, no new consent — cost if wrong: one extra 404 per import on sites without a card.
Task 1: Ruling: nesting depth is counted on raw text outside double-quoted strings, limit 64, for JSON and HOCON alike — a HOCON comment holding an unmatched double quote could miscount — cost if wrong: a rare valid HOCON file refused as nested too deeply.
Task 1: complete (commits cb2062a..6f51b72, tests: bash -c 'cd web && npm test' → ℹ duration_ms 5578.7931)
Task 2: Ruling: importSite reads GET /api/sites to find the earlier version; if that read fails it saves without review (the save itself then reports the backend) — cost if wrong: during a backend blip a changed site could be saved without the review.
Task 2: e2e full suite 25/25 (t2-e2e-full.txt).
Task 2: complete (commits 6f51b72..0f0619a, tests: bash -c 'cd web && npm test' → ℹ duration_ms 5561.0895)
Task 3: Ruling: a later check that no longer finds the code returns the site to pending and clears verifiedAt (owner removed it) — the plan didn't say; an honest current state matters more than history — cost if wrong: a flaky host briefly shows "not verified".
Task 3: Ruling: the concurrent-import fix (#8) is tested by forcing the race (the existence check sees nothing, the row exists) because the in-memory D1 stub serialises requests — cost if wrong: none; the upsert is what real D1 needs.
Task 3: Ruling: public IPv6 literals are allowed; unspecified, loopback, unique-local, link-local and IPv4-mapped are refused — cost if wrong: an exotic IPv6 private range slips through (Workers can't reach private networks anyway).
Task 3: complete (commits 0f0619a..5da9ae9, tests: bash -c 'cd worker && npm test && cd ../web && npm test' → ℹ duration_ms 5542.4389)
Task 4: Ruling: partner hops are steps whose peerOrigin isn't the tested site — the plan said "origin equal to this site's host", but the runtime records the top page (W3GENT) as origin on every remote_call — cost if wrong: none found; unit tests pin the runtime's shape.
Task 4: Ruling: a grounded capability counts as used when a tool step ends ok and is a website_ action, or (when MCP servers are declared) a tool that isn't one of its agents or a URL — cost if wrong: an unusual peer tool name could be read as an MCP tool when the site also declares MCP.
Task 4: Ruling: reasonSentence moved to src/lib/agentic/reasons.js (re-exported from importSite.ts) so the plain-JS report can use the same sentences — cost if wrong: none.
Task 4: complete (commits 5da9ae9..1334cd4, tests: bash -c 'cd web && npm test' → ℹ duration_ms 6094.1279)
Task 5: Ruling: report tokens are 43 base64url characters (32 random bytes) — the plan's Global Constraints said 32 characters but its Task 5 routes and smoke check said 43; 43 matches the workspace secret's strength — cost if wrong: none.
Task 5: Found and fixed (pre-existing, Plan 2): web/src/app/api/[...route]/route.ts exported only GET and POST, so Remove site, remove connection and Stop sharing all failed with 405 in the browser. Test "removing a site in the browser really removes it" RED→GREEN (t5-remove-red.txt, t5-green.txt).
Task 5: Ruling: a test dropped by the keep-latest-20 rule deletes its share too (worker test) — cost if wrong: none.
Task 5: complete (commits 1334cd4..c466c9b, tests: bash -c 'cd worker && npm test && cd ../web && npm test' → ℹ duration_ms 7134.2531)
Task 6: Ruling: hop consent (#10) shows the partner's label, its host and the request text; the runtime only gives a host, so no scheme is shown — cost if wrong: an http loopback partner is shown without "http://" (local only).
Task 6: browser suite 29/29 (t6-full.txt).
Task 6: complete (commits c466c9b..cf643b2, tests: bash -c 'cd web && npm test' → ℹ duration_ms 7438.9799)
Final: Ruling: the whole-branch review runs before Task 7's deploy, so production gets reviewed code — cost if wrong: none.
Final review: fresh reviewer (opus), 0 critical, 7 important, 14 minor. Verdict: with fixes.
Final: Ruling: re-graded — all 7 Important enter the fix pass (manifest-only changes skip review; declined runs show false failures; public report leaks router error text; shares unrevocable after reload; shared report says "seen in this browser" to strangers; cosmetic path untested; list-form wildcard missed).
Final: Ruling: plan-level "reads, writes, irreversible" — action effects aren't in a site's public files (they're registered in its code), so the trust card says so plainly instead of guessing — cost if wrong: less detail until sites publish effects.
Final: Ruling: plan-level wildcard rule — a "*" downstream rule fails the from-files check only on an agent that calls a partner network; on others it can't cross a site boundary — cost if wrong: none found.
Final: Ruling: plan-level "each test gets a shareable report" — earlier tests get Share / Stop sharing too (part of fix #4).
Final: fixed #1 manifest-only change skips review and keeps status — "a manifest-only change is reviewed" + "re-importing a changed manifest resets the status to declared" RED→GREEN, suites 77/115/30
Final: fixed #2 declined run fails the report — e2e "a site tested on other models warns before running" (check-run stays "not run yet") RED→GREEN
Final: fixed #3 public report leaks step error/note text — "a public report carries only safe step fields" RED→GREEN
Final: fixed #4 shares unrevocable after reload / older tests — "site detail says which tests are shared" + e2e reload-then-stop RED→GREEN
Final: fixed #5 shared report says "seen in this browser" to strangers — "a shared report says the sharer's browser reported it" + e2e RED→GREEN
Final: fixed #6 cosmetic path untested — "changed files with nothing W3GENT reads changed are cosmetic" + e2e "a cosmetic change saves without a review and says so" RED→GREEN (fixture /__reset added)
Final: fixed #7 list-form wildcard — "a wildcard written inside a list or string is a wildcard" + "a wildcard fails … only on an agent that calls a partner" RED→GREEN
Final: also fixed with the same code (minors): fields an older snapshot never recorded aren't listed as changes; bridge fact restored on the trust card; e2e fixture reset route.
Final: minor (deferred): shared report joins the site's current snapshot with an old test (store a snapshot hash with the test).
Final: minor (deferred): importSite downloads the whole site list to find one (add ?networkUrl=).
Final: minor (deferred): a transient check failure un-verifies a site (downgrade only on 200-without-code or 404).
Final: minor (deferred): safe-fetch misses [::7f00:1], 64:ff9b::/96, 2002::/16, 198.18/15, 224/4+, "localhost." (low risk on Workers).
Final: minor (deferred): model-warning dialog: Escape and focus trap.
Final: minor (deferred): a crafted snapshot (non-string agentCard.name, non-array downstream) can crash a component; validate shape in the worker or coerce in components.
Final: minor (deferred): the race path records site.added for an existing row.
Final: minor (deferred): same-host partners aren't counted as partner hops (conservative not_run).
Final: minor (deferred): no noindex on /report/[token].
Task 7: complete (commits cf643b2..58f190c, tests: bash -c 'cd web && node scripts/smoke-live.mjs' → all checks passed)
