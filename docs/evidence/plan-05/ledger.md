# SDD ledger — plan: C:/W3GENT/docs/superpowers/plans/2026-11-25-w3gent-05-reuse.md

Branch feat/w3gent-reuse cut from main at 2170000 (plan commit d13a3b3). Spec: design §7.7, §7.12.1–2, §7.3, §7.4.

Pre-flight:
| Producer → Consumer | Produces | Consumes | Found |
|---|---|---|---|
| T1 → T2/T3 | fetchDeclaration, reuseFor, frameAncestorsFor | capability capture, share create, embed view | consistent |
| T2 → T3 | shares table with counters | embed view, events | consistent |
| T2/T3 → T4 | Worker routes | proxy ALLOWED_ROUTES, fetchEmbedView | consistent |
| T3/T4 → T5 | EmbedView via x-w3g-embed | EmbedView component | consistent |
| T5 → T6 | /embed/:token, snippet, schema-form | ShareComposer preview, embed code | consistent |
| T2 → T7 | GET /capabilities, shares routes | agent actions | consistent |
| T1 examples → T8 | community/examples/*.json | provider .well-known files (kept equal by test) | consistent; T8 adds the embed-test origin to the examples |
Task 0: complete (commits d13a3b3..84b6f3b, docs only)
Task 1: Ruling: the VoltParts watch safe_fields are stock, price and revision (no updatedAt): the live feed has updatedAt at the top level, not per item — cost if wrong: Plan 6 adds it from the feed root.
Task 1: complete (commits 84b6f3b..6afa939, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 3556.661)
Task 2: Ruling: acting on a revoked share returns 409 `share_revoked` (the plan said 409 with no reason string) — cost if wrong: none; a UI shows "already revoked".
Task 2: Ruling: the Plan 3 "non-array downstream" minor is privateFields[].downstream (snapshots have no top-level downstream); validSnapshot checks privateFields, agentCard's string fields and modelPolicy too, and a real VoltParts snapshot passes — cost if wrong: none.
Task 2: Ruling: shares made per day use their own bucket (`wsharecap`), separate from report shares (`wshare`) — cost if wrong: none.
Task 2: complete (commits 6afa939..cf52487, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 5031.928)
Task 3: Ruling: an invalid declaration at view time shows withdrawn (reuse off, basis declaration_invalid), while a transient failure shows unavailable — matches the reuse rule — cost if wrong: none.
Task 3: complete (commits cf52487..adc17c9, tests: bash -c 'cd worker && npm test' → ℹ duration_ms 5305.1125)
Task 4: Ruling: the new proxy and CSP tests live in new files (reuse-proxy.test.mjs, csp-scope.test.mjs) beside backend/headers tests — cost if wrong: none.
Task 4: Ruling: proxyApi takes a `timeouts: { normal, slow }` override (and keeps `timeoutMs`) so the 25 s path is tested without waiting — cost if wrong: none.
Task 4: Ruling: buildCsp defaults to scope "app" so earlier callers and tests keep their meaning; the middleware passes cspScope(path). The matcher also skips /embed.js and /w3gent/ (static scripts) — cost if wrong: none.
Task 4: complete (commits adc17c9..c6d0d0f, tests: bash -c 'cd web && npm test' → ℹ duration_ms 7545.863)
Task 5: Ruling: the snippet's iframe title is "<data-w3gent-title or Capability> on W3GENT", because the snippet doesn't know the provider's name before the embed loads; the share page's iframe code (Task 6) writes "<provider> on W3GENT" — cost if wrong: a generic title until the host sets data-w3gent-title.
Task 5: Ruling: flattenResult keeps leaves up to three path steps (array items numbered from 1) — the plan said "depth 2", which would drop a quote's list items — cost if wrong: none.
Task 5: Ruling: in local mode (W3GENT on loopback) "*" also accepts loopback host pages for the envelope, as the CSP's local mode does; production "*" means https only — cost if wrong: none.
Task 5: Ruling: "the framed embed has no workspace" is asserted inside the write e2e (requests from every frame are recorded across both writes) instead of a separate test — cost if wrong: none.
Task 5: Ruling: the landing's globe-texture preloads moved from the root layout to the landing page (360 KB that every embed and app page downloaded); guarded by preload.test.mjs — cost if wrong: none; React hoists the links into <head>.
Task 5: Ruling: write_opened is reported after the window closes (with the outcome), and not at all when the browser blocked the pop-up — cost if wrong: a count missing when a viewer abandons a write mid-way in a way the runtime can't see.
Task 5: browser suite 40/40 (t5-full.txt).
Task 5: complete (commits c6d0d0f..1bbb9dd, tests: bash -c 'cd web && npm test' → ℹ duration_ms 7049.1282)
Task 6: Ruling: capture also reads /.well-known/w3gent.json in the browser (same consented origin) to flag a manifest block that differs; the trust card's "Reuse declaration" line is derived from the capabilities' bases (what W3GENT's server last read) — cost if wrong: the mismatch note shows only right after a read in this page.
Task 6: Ruling: after publishing, the capability row says "Share published" and points to "Your shares" (the share card lives once, on the Capabilities page) instead of a second card in the row — cost if wrong: one scroll.
Task 6: Ruling: preset inputs never include fields whose names look personal (name, email, phone…) or requested_from, matching the Worker's args rule — cost if wrong: none.
Task 6: Ruling: the verified-owner panel lists every workspace's shares of the base (as the Worker returns); the e2e picks its share by data-share-id because local D1 keeps earlier runs — cost if wrong: none.
Task 6: browser suite 42/42 (t6-full.txt).
Task 6: complete (commits 1bbb9dd..ddce6b9, tests: bash -c 'cd web && npm test' → ℹ duration_ms 7187.7404)
Task 7: Ruling: the agent e2e lives in reuse.spec.ts (it needs the shop fixture helpers) instead of foundation.spec.ts — cost if wrong: none.
Task 7: Ruling: the conformance test was written in the same step as the HOCON change; its RED was confirmed afterwards by stashing the HOCON and manifest changes (9/10, then 10/10) — cost if wrong: none.
Task 7: Ruling: publish_share sends no preset inputs (args {}), since the agent never fills inputs a viewer types; the Capabilities page sets presets — cost if wrong: an agent-made share starts with an empty form.
Task 7: browser suite 43/43 (t7-full.txt).
Task 7: complete (commits ddce6b9..b8c5e39, tests: bash -c 'cd web && npm test' → ℹ duration_ms 7670.2006)
Task 8: Ruling: provider-sites/.gitignore ignored */public/.well-known/ (the official build writes nsdeploy files there); it now ignores the folder's contents except w3gent.json, so the declarations are tracked; a local build keeps them and the manifest block — cost if wrong: none.
Task 8: Ruling: the provider smoke check also asserts the manifest block equals the file and W3GENT is an allowed peer — cost if wrong: none.
Task 8: Ruling: embed-test's page.css is a separate file (style-src 'self' would allow inline too, but a file keeps the CSP honest) — cost if wrong: none.
Task 8: complete (commits b8c5e39..4ace21a, tests: bash -c 'cd provider-sites && npm test' → ℹ duration_ms 4736.1862)
Final: Ruling: the whole-branch review runs before Task 9's deploy, as in Plan 4 — cost if wrong: none.
Final review: fresh reviewer (opus), 1 critical, 5 important, 10 minor. Verdict: with fixes.
Final: Ruling: Minor #10 (a full-page cancel stores a `cancelled` attempt in the viewer's own workspace) stands — §7.3 lists cancelled as an action_attempt status and the plan's Global Constraints name it; Review Focus 5's "cancel stores nothing" means nothing at the provider and nothing in the share owner's records — cost if wrong: one row in the viewer's own activity.
Final: Ruling: the reviewer's declined lines (verification freshness before site-owner actions; x-forwarded-for trust; plaintext tokens and links in the agent's context; opened counting crawlers; safeFetchText internals; runtime internals; watch semantics; Task 9; visual polish) are each owned by an earlier plan, the plan's own constraints, or a later plan; none changes what a person gets from this branch — cost if wrong: none.
Final: fixed Critical #1 reuse read on a write action became a write share (and "*" on it) — "final review: reuse read on a write action never makes it reusable…", "…a write action declared with reuse read can't be shared", "…a write share is withdrawn when its declaration says read, disappears or names another network" RED→GREEN; schema "*" now needs effect read too; suites worker 149, web 182, root 6, providers 127, browser 44
Final: fixed Important #1 requested_from from typed/preset text — "final review: requested_from comes only from the observed host…", "…requested_from can't be preset" RED→GREEN, e2e "…unknown and can't be retried" asserts no requested_from field (RED on the old embed)
Final: fixed Important #2 unescaped provider name in embed code — "final review: embed code escapes the provider name in every attribute" RED→GREEN
Final: fixed Important #3 retry offered after an unknown write — e2e "a write whose window closes without an answer is unknown and can't be retried from the page" RED (old embed)→GREEN
Final: fixed Important #4 a site owner could lift the share owner's pause — "final review: a site owner can't lift a pause the share's owner made" RED→GREEN
Final: fixed Important #5 browser-posted provider name/description shown as the provider's words — "final review: a share's provider name and description come from the provider's declaration, not the browser" RED→GREEN (undeclared: the network name and no description)
Final: minor (deferred): an `unavailable` view from the middleware sends frame-ancestors 'none' instead of the share's origins, so hosts see a refused frame rather than the "couldn't check" copy.
Final: minor (deferred): the embed view's declaration fetch uses the 8 s default while the middleware waits 3 s.
Final: minor (deferred): buildCsp defaults to scope "app" (the permissive one); default to "page".
Final: minor (deferred): requests with next-router-prefetch skip the middleware on /embed (no CSP; the page trusts a client x-w3g-embed for that response only).
Final: minor (deferred): no-op pause/resume record activity, and control actions have no daily limit.
Final: minor (deferred): embed events for write kinds are accepted on read shares.
Final: minor (deferred): schema and parser differ on empty name/description and duplicate embed_origins.
Final: minor (deferred): the snippet takes W3GENT's origin from its own src, so a self-hosted copy frames the wrong origin; document or fall back.
Final: minor (deferred): test gap — the unknown path is covered by one e2e (window closed) only.
Task 9: Ruling: the first production web build failed (Vercel uploads only web/, so build-agent couldn't copy ../community/embed/w3gent-embed.js); web/public/embed.js is now a committed copy kept byte-identical by embed-snippet.test.mjs; production was untouched by the failed deploy — cost if wrong: none.
Task 9: Ruling: `vercel link` in embed-test wrote .env.local (an OIDC token) and a .gitignore; the CLI's default ignore list kept it out of the upload (/.env.local is 404) and both files were deleted; .vercel stays git-ignored at the root — cost if wrong: none.
Task 9: Ruling: the Overview still said sharing was being built (seen on production); fixed with a source test and redeployed — cost if wrong: none.
Task 9: complete (commits dce3e1a..HEAD, tests: node web/scripts/smoke-live.mjs → all checks passed; provider smoke → All checks passed)
