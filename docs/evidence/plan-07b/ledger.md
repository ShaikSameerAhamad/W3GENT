# SDD ledger — plan: C:/W3GENT/docs/superpowers/plans/2026-11-26-w3gent-07b-webagentica-interop.md

Branch feat/w3gent-webagentica cut from main at dd031ce (plan commit e99e9e0). Spec: design §7.13 (+ §7.14 from Task 0); WebAgentica specs agent-pkg-v0 §2/§3/§5/§7/§8, signed-document-v0, agent-index-v0 (read 26 Nov).

Pre-flight:
| Producer → Consumer | Produces | Consumes | Found |
|---|---|---|---|
| T1 → T2 | verifyPackage, summarise | site package check | consistent |
| T1 → T4/T5 | jcs | activity hash, index signature | consistent |
| T2 → T3 | /packages routes, PackageCheck | UI, trust card | consistent |
| T2 → T5 | package_checks (public rows) | index entries | consistent; listing recheck writes public rows (T5) |
| T1 helpers → T3 | worker/tests/pkg-helpers.mjs | e2e fixture packages | consistent (web e2e imports worker test helper) |
Task 0: complete (commits e99e9e0..54b9c45, docs only)
Task 1: Ruling: a declared member size beyond the archive is package_not_zip (bounds are checked before the 2 MiB member limit), as the plan's Review Focus 1 asks — cost if wrong: none.
Task 1: Ruling: the module was also checked (not committed) against WebAir's real 0.8.0 package: verified, signer sha256:2e53acce…, 9 permissions, 7 tools — cost if wrong: none.
Task 1: complete (commits 54b9c45..0da6f57, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 3898.492)
Task 2: Ruling: the page W3GENT reads is the URL the visitor pasted (often the home page), and a path ending in "/agent.pkg" or "<name>.agent.pkg" is checked directly as a package — WebAir's own package is at /agent.pkg — cost if wrong: none.
Task 2: Ruling: new reasons the plan didn't list: package_page_unavailable (the page couldn't be read), package_not_found (the linked package is 404), package_check_not_found (delete of an unknown id); transient package fetch failures are status unavailable — cost if wrong: none.
Task 2: Ruling: safeFetchBytes shares safeFetchText's code (safeFetch(…, asBytes)), and a declared content-length over the cap is refused before reading, for both — cost if wrong: none.
Task 2: complete (commits 0da6f57..3e11c11, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 6292.4271)
Task 3: Ruling: the e2e helper accepts a remembered consent (the per-origin, per-session rule), because the trust-card test imports the shop first — cost if wrong: none.
Task 3: Ruling: the trust card gets the workspace's latest check for the site's origin from the site page (one GET /api/packages), not a new Worker field — cost if wrong: none.
Task 3: browser suite 65/65; web 236/236.
Task 3: complete (commits 3e11c11..f3cc740, tests: bash -c 'cd web && npm test' → ℹ duration_ms 5804.2208)
Task 4: Ruling: the chain insert is a single INSERT … SELECT … WHERE (latest hash) IS ?, retried up to 5 times (the plan said 3) and then an error, so concurrent writers never fork the chain — cost if wrong: an activity write fails under heavy contention instead of forking.
Task 4: Ruling: the export link is a plain <a download> with a one-line lint exemption (@next/next/no-html-link-for-pages), since it downloads API JSON, not a page — cost if wrong: none.
Task 4: browser suite 66/66; web 236/236; worker 246/246; eslint 0 errors.
Task 4: complete (commits f3cc740..b736793, tests: bash -c 'cd worker && npm test && cd ../web && npm test' → ℹ duration_ms 6045.0154)
Task 5: Ruling: the listing check and the daily recheck call checkListedPackages after a site is (re)listed, inside the existing per-row budget (≤ 1 page + 3 package fetches); a hidden listing keeps its rows but the index filters by listing status — cost if wrong: a daily run may stop at the subrequest limit sooner, and later rows are rechecked the next day.
Task 5: Ruling: the index content also carries a description sentence ("Metadata, never authority …"), which the agent-index schema allows — cost if wrong: none.
Task 5: Ruling: Docs explain the signed index without the key fingerprint until Task 7 generates the key; Task 7 adds it — cost if wrong: none.
Task 5: complete (commits b736793..b0a85dd, tests: bash -c 'cd worker && npm test && cd ../web && npm test' → ℹ duration_ms 5818.4496)
Task 5: Ruling: the Task 5 commit lacked fetchSignedIndex in index-json.d.ts (tsc failed; unit tests don't typecheck); fixed in a follow-up commit, and every later task runs tsc before committing — cost if wrong: none.
Task 6: Ruling: the site page also says "W3GENT stops a live test sooner, after 60 seconds." beside the exact at-most line, because W3GENT's live test deadline (60 s) is tighter than the runtime's 90 s; Compare adds "Each site you compare runs as its own message." — cost if wrong: none.
Task 6: Ruling: the e2e for the at-most line was written before the UI change but first run after it (the unit test was RED first) — cost if wrong: none.
Task 6: browser suite 67/67; web 239/239; eslint 0 errors.
Task 6: complete (commits b0a85dd..0a39db7, tests: bash -c 'cd web && npm test' → ℹ duration_ms 5829.0522)
Final: Ruling: the whole-branch review runs before Task 7's deploy, as in Plans 4–7 — cost if wrong: none.
Final review: fresh reviewer (opus), 1 critical, 7 important, ~18 minor. Verdict: with fixes.
Final: fixed Critical #1 /index.agents.pub.pem was gitignored ("*.pem") — "the public key route is not ignored by git" RED→GREEN (web/.gitignore re-includes the route).
Final: fixed Important #2 the index version could be reused with other content under concurrency, and the hash covered entries only — the published content is stored (index_meta.content_json, migration 0011) and served as is; the bump is a conditional UPDATE/INSERT OR IGNORE, and the hash covers the whole content. "two requests that see a change at the same moment publish one version…" passed on the stub D1 before the fix (it runs statements one at a time), so its RED could not be shown; the conditional write is the fix for real D1.
Final: fixed Important #3 one bad or duplicate entry could make a WebAgentica reader refuse the whole index — "an entry a WebAgentica reader would refuse is left out, and duplicates are dropped", "names and descriptions are cut by code points, never splitting a character" RED→GREEN (one-line texts, code-point clip, id/semver/https:443/hash patterns, dedupe package_url and package_id@version).
Final: fixed Important #4 summarise re-parsed big members per tool (398 ms measured) — "a tool contract over 64 KiB is not parsed…" RED→GREEN (memo per member, 64 KiB contract cap); listed sites check only their first package.
Final: fixed Important #5 a transient failure deleted a listed site's public rows, and subrequest_limit didn't stop the recheck — "a listed site keeps its rows when a check can't run now…", "a listed site with several links checks only its first package", "a listed check reports a subrequest limit so the recheck can stop" RED→GREEN (listings.js breaks on stop).
Final: fixed Important #6 redirects and HTTP errors were reported as a bad zip — "fetch failures say what happened…" RED→GREEN (5xx/429 unavailable; package_redirects, package_http_error, invalid_url).
Final: fixed Important #7 the chain lookup had no index and verify was unbounded — "the chain has an index for its lookup, and verify checks only the newest records it's asked to" RED→GREEN (activity_chain index; verify checks the newest 2000, reports count and checked).
Final: fixed Important #8 the trust card said "verified" without the trust words — e2e "the trust card of an imported site that publishes a package says so" RED→GREEN with a neutral pointer ("Links an agent package · see what W3GENT found on Discover").
Final: minor (deferred): a UTF-8 BOM before integrity.json is accepted (TextDecoder strips it).
Final: minor (deferred): §2 rules not enforced — payload-type allowlist, UTF-8/no NUL, Windows-reserved names, 256-payload count (MAX_MEMBERS counts envelope), local-header-only data-descriptor flag, CRC-32, manifest schema — so "Verified" may show for a package a WebAgentica reader refuses (the trust words already say what is and isn't proven).
Final: minor (deferred): atob accepts unpadded base64 and whitespace for key and signature.
Final: minor (deferred): the link attribute regex matches data-rel/data-href, counts links in comments/scripts, ignores <base href>, and doesn't check the page's content type.
Final: minor (deferred): the consent copy says "home page" though the pasted URL may be a deep page or the package itself.
Final: minor (deferred): "90 seconds" is the runtime's start deadline, not a hard cap (calls already started may run past it).
Final: minor (deferred): PackageCard shows unknown sideEffects as "reads", has no tools-truncated note, and li keys can repeat.
Final: minor (deferred): safeFetch returns on an over-cap content-length without cancelling the body.
Final: minor (deferred): the signed index has no entry cap against WebAgentica's 1 MiB reader limit.
Final: minor (deferred): importSigningKey doesn't check that x matches d (the smoke check would catch it).
Final: minor (deferred): if recordActivity throws after a check is stored, the request returns 500.
Final: minor (deferred): test gaps — no committed local/central name-mismatch test; no cross-implementation golden vector (WebAir check not committed); no real-concurrency test for index versioning; the activity concurrency test doesn't assert that a retry ran.
Final: Ruling: declined lines — DNS rebinding (existing safe-fetch behaviour, Plan 8 security); the agent-index schema's exact maxLength values (code-point caps 128/200/64/300 chosen conservatively); whether the CLI deploy shipped the ignored file (fixed either way); workerd CPU exactness (the cap and memo bound it); WebAgentica browser behaviour beyond the spec (owner check in Task 7); operator rewriting the chain (the copy says it isn't an attestation); the Docs fingerprint (Task 7); the Plan 4 minors (folded as planned) — cost if wrong: none.
Final: fixes verified — suites worker 262, web 240, browser 67/67, tsc clean, eslint 0 errors.
Task 7: deployed — INDEX_SIGNING_JWK secret (scratch file deleted; fingerprint sha256:a14f8986…a2ec in Docs), migrations 0010–0011 remote, Worker 291d4db9 (both crons), web prod (smoke 23/23, signed index verifies with its key).
Task 7: Ruling: production showed the package card's two-column lists overflowing in the narrow app column; fixed with overflow-wrap and xl-only columns, checked in the browser (0 overflowing items) rather than by a test — cost if wrong: a cosmetic regression unnoticed by tests.
Task 7: Ruling: the signed index is published with 0 entries (no publicly listed site publishes a package; W3GENT doesn't list sites without their owner) — cost if wrong: none; it fills as owners list sites.
