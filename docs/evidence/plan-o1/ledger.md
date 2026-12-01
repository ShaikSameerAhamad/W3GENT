# SDD ledger — plan: docs/superpowers/plans/2026-12-01-w3gent-o1-owner-workspace-structure.md

Pre-flight: Task 1 produces filesCheck/verified on GET /sites and the dashboard routes; Task 2 useSites and Task 3 HealthCard/Task 5 DashboardToggle consume them — names match (filesCheck {checks, checkedAt}, verified, dashboard {on, createdAt}). Task 2 front door consumes useSites; Task 3 consumes useAsk/HelpLink/Skeleton from Task 2 — match.
Task 0: Ruling: the mockups are a Design canvas artifact (4 .dc.html artboards + canvas.json, copied to docs/mockups/o1/) instead of one index.html — the canvas gives clickable artboards side by side — costs nothing if wrong: the files are kept in git either way.
Task 0: Ruling: owner approved the mockups after three rounds (2 Dec); the plan's Global Constraints now carry the approved shell (sidebar 244/rail 72/phone tab bar), switcher menu, Ask panel + command palette, header status pill, trimmed Overview with real data only, and the split onboarding — they replace the drawer/nav/onboarding constraints — cost if wrong: layout rework in Task 2–3.
Task 0: Ruling: Task 2's AskDrawer.tsx becomes AskPanel.tsx plus CommandPalette.tsx, and icons live in web/src/components/shell/icons.tsx — the approved design has a palette and a floating panel — none.
Task 0: complete (commits 985ef4c..52cd118, tests: node -e 0 → (no output))
Task 1: Ruling: POST /sites/:id/dashboard returns url as the path /d/<token> (the Worker has no app-origin setting); the web prefixes its own origin — none.
Task 1: Ruling: no browser proxy route for public/dashboards — the /d page reads it server-side with the backend key like index-json does, so the proxy's no-store override never applies — cost: Task 5 must add the server fetch.
Task 1: Ruling: an unreachable site (any check detail ending 'couldn't be reached' or 'took too long', or the subrequest cap) answers 503 site_unreachable and keeps the stored result — a 404 or CORS failure is a real result and is stored.
Task 1: complete (commits 52cd118..56c2ee0, tests: bash -c 'cd worker && npm test >/dev/null 2>&1 && cd ../web && npm test >/dev/null 2>&1 && echo all-green' → all-green)
Task 2: Ruling: the /app front door page, the onboarding render and the client redirects (capabilities, list, activity) land with the tasks that build their targets (front door + capabilities/list redirects in Task 3, activity in Task 4), so no commit sends people to a page that doesn't exist yet — Task 2 ships frontDoor() and its unit tests only.
Task 2: Ruling: 'Add a site' in the switcher goes to /app?add=1, which Task 3's front door renders as onboarding even when sites exist (no dialog) — simpler and keeps one onboarding screen.
Task 2: complete (commits 56c2ee0..ac57c2d, tests: bash -c 'cd web && npm test >/dev/null 2>&1 && echo green' → green)
Task 3: Ruling: the old landing tokens (surface, divider, charcoal, muted, ivory) are remapped to the workspace surfaces on the shell root, so the moved components (TrustCard, ListingPanel, CapabilityList, ConnectionPanel, SiteSharesPanel) match without a rewrite — cost: they keep 8 px radii and older type sizes until restyled.
Task 3: Ruling: tests/preload.test.mjs asserted the deleted Overview's copy; rewritten to the same promise (no 'being built', Watches and Actions reachable from the shell and onboarding).
Task 3: Ruling: the onboarding preview draws shapes only (no numbers), per the Global Constraints; the e2e specs listed in Task 3 Step 1 are written in Task 6 with the other new specs. Verified by hand on the local stack: onboarding → Overview with a 9/9 server check, Health, Actions, palette, Ask panel, phone layout.
Task 3: complete (commits ac57c2d..480052e, tests: bash -c 'cd web && npm test >/dev/null 2>&1 && echo green' → green)
Task 4: e2e run on the moved pages: 65/67 passed; the 2 failures (reuse:179, watches:208) typed to the agent without opening the Ask panel — helpers now open it (openAsk), not re-run yet.
Task 4: Ruling: an Ask W3GENT button sits in the sidebar foot on every page (onboarding has no header), and onboarding shows the workspace notice (cookie blocked, backend down, limit) the old Overview showed.
Task 5: Ruling: the landing CTA stays 'Launch Studio' (the owner's design handoff fixes it everywhere); only a secondary 'See a live dashboard' link is added when NEXT_PUBLIC_DEMO_DASHBOARD is set. No .env.example exists, so the variable is documented in evidence instead.
Task 5/6: dashboard.spec, workspace-shell.spec and mobile.spec written, not yet run.
Task 6: e2e full run 79/82, then the 3 failures fixed and re-run green (dashboard, discover:194, mobile, workspace-shell all pass): verify test accepts either refusal (a shared fixture file from an earlier test), phone test waits for the heading not networkidle (the agent keeps a connection), palette test waits for hydration. Two product fixes from these: the palette input autofocuses; Ask's question hand-off waits up to 10 s for the runtime's chat box.
Task 4: complete (commits 480052e..7962586, tests: bash -c 'cd web && npm test >/dev/null 2>&1 && echo green' → green)
Task 5: complete (commits 480052e..7962586, tests: bash -c 'cd web && npm test >/dev/null 2>&1 && echo green' → green)
Task 6: complete (commits 480052e..7962586, tests: bash -c 'cd web && npm test >/dev/null 2>&1 && echo green' → green)
Final review: fresh opus reviewer, verdict "With fixes": 0 critical, 4 important, minors below.
Final: fixed alert/Watches links sent people to the last opened site — tests/preload.test.mjs "alert and Watches links never send people to whichever site was opened last" RED→GREEN, suite web 260/260
Final: fixed switcher menu clipped by the scrolling sidebar (rail and full) — e2e workspace-shell "the site switcher's menu is fully visible at 900px/1280px" RED→GREEN (menu was 97 px off-screen), full e2e re-run
Final: fixed shares vanishing from Actions & kit when a capability record is dropped — tests/site-shares.test.mjs RED→GREEN (sharesOfSite matches by network)
Final: fixed public dashboard kept "Verified" after the proof was removed (unlisted sites) — worker owner-workspace "a public read re-checks an ownership proof older than a day…" RED→GREEN, worker 275/275; Health copy corrected
Final: minor (deferred): Health sections are in fixed order, so a failing full test isn't on top
Final: minor (deferred): #package has no PackageCheck prefilled with the site
Final: minor (deferred): Watches still shows "Loading…" text instead of a skeleton; pages outside a site rely on the sidebar Ask button
Final: minor (deferred): Actions & kit shows "None yet" for shares while capabilities load
Final: minor (deferred): MovedTo: /app/list#x becomes …#listing#x; capabilities fallback is /app?add=1 (forces onboarding for someone with watches but no sites)
Final: minor (deferred): Settings' querySelector(location.hash) throws on a non-selector hash
Final: minor (deferred): an unverified site's dashboard can't be turned off in the UI (it shows paused; DELETE works)
Final: minor (deferred): sites.js comment claims a daily recheck writes files_check
Final: minor (deferred): the More sheet has no Esc close or focus handling
Final: minor (deferred): SiteSwitcher defines Row inside render
Final: minor (deferred): test gaps — boot counted by #w3gent-agent nodes not a boot spy; no UI e2e for the unreachable copy, the switcher group flip after inline verify, onboarding's 30 s timing, or the switcher/tab row at 375 px
Final: Ruling: the landing button stays "Launch Studio" — the owner's design handoff fixes that wording everywhere; the plan's "Add your site" is superseded by that standing rule; recorded for the owner in the PR — cost: one label change if they prefer the plan's wording.
Final: Ruling: stale public health (the server file check refreshes only when someone opens the site's pages) — the dashboard shows "Checked … on <date>", so a reader sees its age; a scheduled recheck of every verified site is O2's ("the daily file recheck for every verified site") — cost: an old date on a quiet dashboard until O2.
Final: Ruling: a permanently unreachable site keeps its last good result — honest because the pill and dashboard show the check date, and storing an unreachable result would flip healthy sites on a single network blip; O2's daily recheck adds a failure streak — cost: a long-dead site looks healthy with an old date.
Final: Ruling: /d reads share one rate bucket if Vercel ever omits the forwarded IP — Vercel always sets x-forwarded-for; acceptable — cost: 600 reads/day shared in that case.
Final: Ruling: "/" opens the palette, not Ask — the approved plan constraints say palette; the palette's last row opens Ask — none.
Final: suites after the fix pass: worker 275/275, web 260/260, tsc clean, lint 0 errors (1 old warning in inspect.js), e2e 83/84 with watches.spec:103 timing out once in the long run; it passed alone (9.7 s) and in both earlier full runs — recorded as flaky, not a regression.
Final: Ruling: production check showed sites named by their network name (VoltParts appeared as 'parts_supply', including on the public dashboard a judge would open); fixed before PR — the snapshot keeps the manifest's brand and every screen (switcher, palette, headers, verify card, dashboard) uses siteDisplayName (brand without a trailing 'Agent'). tests/site-name.test.mjs + worker 'names the site by its brand' RED→GREEN; suites worker 276/276, web 262/262, e2e 84/84 — cost: existing workspaces show the brand after their site's files are re-read.
