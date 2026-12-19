# W3GENT — Track H Status

**Status:** G3 passed (26 Nov 2026). Update after every working session. Don't mark any gate passed without evidence. This tracker covers the hackathon release only, not full product v1.

## Current build snapshot

- Current G gate: G3 passed (Plan 6, 26 Nov 2026); G2 passed (Plan 2 discover/verify/connect live, 24 Nov 2026). Plan 3 Trust live 24 Nov (trust card, ownership proof, change review, per-site §6 conformance report, shareable reports, model warning): docs/evidence/plan-03. Plan 4 Open discovery live 25 Nov (open index with no ranking, index.json CC0, list your site with verified owners and a daily recheck, compare across sites, agent search, Otari and NANDA): docs/evidence/plan-04. Plan 5 Reuse live 25 Nov (provider declarations, capability records, share links and embeds on a separate origin, revocation, provider-window writes, agent share actions): docs/evidence/plan-05. Plan 6 Watches live 26 Nov (declared public feeds, the Worker's every-minute cron with backoff and stale state, deduped events, Web Push with the tab closed, browser recheck, provider-window confirm with a locked outcome, agent watch actions): docs/evidence/plan-06. Plan 7 Called by others live 26 Nov (W3GENT's bridge shares list_public_watchable and start_watch; watches started in W3GENT's own window from Mendwell's chat; check_partner both ways): docs/evidence/plan-07. Plan 7b WebAgentica interop live 26 Nov (WebAgentica agent.pkg 0.1 verified by W3GENT's server, a signed agent index in WebAgentica's format, hash-linked activity, an at-most line before runs, credits): docs/evidence/plan-07b. Since then (2–3 Dec): the owner workspace O1–O3 (docs/evidence/plan-o1, plan-o2, plan-o3) and differentiators 1, 2, 3 and 6 (who's waiting, installable inbox, callbacks to calling sites, receipts wallet; docs/evidence/plan-o2, plan-d3). Next, in the owner's order of 3 Dec: hardening fixes and wider CI, re-pin the Cognizant runtime, differentiators 4, 5 and 7, then Plan 8
- Differentiator 5 (watchable-feed standard) deployed 3 Dec: `/watchable`, JSON Feed, community checker, `<w3gent-watch>` (docs/evidence/plan-d5). Tests: root 8, Worker 419, web 332, provider 159, browser 113/113. Outreach and a button-started production watch are owner-run. No gate status changed. Next: differentiator 7, then Plan 8
- Differentiator 7 (MCP, A2A, check API, badge) deployed 4 Dec: `/mcp`, `/a2a`, Agent Card, `/api/v1/check`, `/badge.svg`, `agent_mcp.available: true` (docs/evidence/plan-d7). Tests: root 8, Worker 457, web 337, browser 115/115; live smoke, official SDK clients and `check_partner` both ways pass. Authenticated MCP not done. No gate status changed. Next: Plan 8
- 4 Dec: Vercel firewall rate limit live on the four agent addresses (300 per 10 minutes per IP; docs/evidence/plan-d7/rate-limit.txt). No gate status changed
- 4 Dec: waiting front door deployed (docs/evidence/waiting-door): a new visitor starts with what they are waiting for. Unit tests root 8, Worker 463, web 344, providers 168; browser 118 (affected files rerun green; CI on the PR). Seller-window confirm on production is owner-run. No gate status changed
- 15-16 Dec: SaaS refine built on branch `feat/saas-refine`. Every app page was rebuilt to the approved mockup with real data only: Dashboard, Inbox and Receipts, Waits with one address box, Discover categories and tags, Compare feed rows, Tour, Settings tabs, Docs search, the read-only example and owner categories. Evidence: docs/evidence/plan-refine.
  - Tests: root 25, Worker 582, web 415, browser 184/184 plus the accessibility pass (contrast AA, focus, reduced motion, 1440 and 375 px).
  - Merged 16 Dec (PR #40) and deployed to production the same day:
    - D1 migration 0021 applied;
    - Worker w3gent-api version c391fb45;
    - web on https://w3gent.vercel.app with `NEXT_PUBLIC_EXAMPLE_DASHBOARD` set (deployed from 6e9b767, which has the same files as the merge d6fd6a7; Vercel blocks GitHub's noreply merge author).
  - Checked live: all 13 app pages answer 200; old routes redirect with 308 and keep their query; `/api/example` serves VoltParts.
  - Fixed after the deploy (16 Dec; not yet deployed):
    - the My sites menu showed each site's icon, name and tick stacked and centred;
    - Firefox: starting a wait hung on "Setting up…" when the notification prompt was ignored.
  - Cross-browser check:
    - live site: 12 pages in Chromium, Firefox and WebKit at 1440, 1024, 768, 390 and 360 px, all loading with no sideways scroll;
    - local: the layout and accessibility checks pass in Chromium and Firefox at 1440, 1024, 768 and 375 px. WebKit can't run locally because the test server is plain http and W3GENT's workspace cookie is https-only.
  - Still the owner's: set categories (VoltParts → Shopping, Mendwell → Repair & services) in Health → Listing. Capability tags fill in at the next daily listing recheck.
  - No gate status changed.
- 18-19 Dec: live feature test of all three production sites (docs/evidence/live-test/report.md). Six faults found, fixed and deployed (PR #46). Chat watch to checked receipt passed in Chrome (VP-31E43CD8); the official check passes on all three sites without an AI key. Tests: root 25, Worker 585, web 430, providers 180. Still the owner's: phone push, official check with a real key. No gate status changed
- 19 Dec: each site's agent states its true limits (no payments, shipping, or cancelling/changing a booking) and gives no figure from memory. Deployed to all three sites; tests root 25, Worker 585, web 433, providers 180; official check PASS on all three without an AI key. No gate status changed
- Build/commit SHA: see `git log`
- W3GENT public URL: https://w3gent.vercel.app
- Provider A HTTPS URL: https://voltparts-agentic.vercel.app (VoltParts, parts and stock)
- Provider B HTTPS URL: https://mendwell-agentic.vercel.app (Mendwell, repair slots)
- Submission status: draft/not submitted
- Last clean browser end-to-end test: 3 Dec 2026, local stack, 107/107; production checks per feature in docs/evidence/plan-o2, plan-o3, plan-d3. CI runs the browser tests from 3 Dec
- Last security scan/test: no dedicated scan or negative suite yet (Plan 8, G5). Each plan gets a fresh whole-branch review; on 3 Dec three known gaps were fixed (prefetch skipping security headers, shared reports mixing versions, duplicate watches)
- Current blocker and next dependency: the runtime pin is 155 commits behind upstream (d6d1591, 2 Dec) and the official validator is not yet published. Owner-run and still pending: production push on a phone, the start_watch window and a reservation from an alert, the callback path from Mendwell (docs/TESTING_GUIDE.md), Cloudflare Access for the ops console
- Spec baseline: MVP Profile 0.2/0.3, both accepted for Stage One per organizers (agentic-web discussion #54)

## Weekly release gates

| Gate | Target | Status | Evidence URL / command / trace | Blocker or owner |
|---|---|---|---|---|
| G0 | historical baseline pin, first-party conforming site | passed | docs/evidence/plan-01; spec 0.2/0.3 ruling in discussion #54 | |
| G1 | two independent persisted providers, working consented peer | passed | docs/evidence/plan-02 (05/06) | |
| G2 | URL import, graph, real diagnostics | passed | docs/evidence/plan-02 | |
| G3 | approved capability reuse and persistent watch source | passed | reuse: docs/evidence/plan-05; watch source: docs/evidence/plan-06 (a production watch on VoltParts' declared stock feed, checked every minute by the Worker cron) | |
| G4 | match notification, recheck, provider-origin write & receipt | partial | e2e watches.spec (real encrypted pushes with the tab closed, recheck, VoltParts-style window confirm/cancel/unknown); production cron evidenced | production push + confirm owner-run (Chrome notifications) |
| G5 | security, conformance, accessible clean-browser UX | not_started | | |
| G6 | public docs, video, screenshot, judge walkthrough | not_started | | |
| G7 | submitted and publicly reachable through judging | not_started | | |

## H implementation requirements

| Requirement | Status | Evidence / test | Notes |
|---|---|---|---|
| H-01 | partial | app shell + landing live; full product screens in later plans | docs/evidence/plan-01 |
| H-02 | evidenced | manifest, w3gent.network.json, links.json public with CORS | smoke-live.txt, check-partner.txt |
| H-03 | evidenced | coordinator → network_specialist → website_get_workspace_state in browser | e2e + production screenshot |
| H-04 | not_started | | |
| H-05 | evidenced | free NVIDIA route without a key, limits 40/10min, 300/day/IP, 3000/day; BYOK panel | smoke-live.txt, Worker llm tests |
| H-06 | not_started | | |
| H-07 | evidenced | exact URL import after consent; distinct CORS, manifest, network-name, invalid-network, consent-denied and HTTPS failures | e2e discover.spec, plan-02 screenshots |
| H-08 | evidenced | read-only graph and edge table from declared files only | 02-voltparts-declared-graph.jpg, graph tests |
| H-09 | evidenced | live browser test with step trace, origins, timings and errors | 03/04 screenshots, live-test tests |
| H-10 | evidenced | VoltParts get_part_availability shared as a link and an isolated embed on https://w3gent-embed-test.vercel.app with live provider data; reserve_part write embed opens VoltParts' window (local e2e; production confirm owner-run) | docs/evidence/plan-05, e2e reuse.spec |
| H-11 | evidenced | a provider-declared public feed (VoltParts get_part_availability, stock) watched on production with typed field, condition and cadence; real source read with value and timestamps | docs/evidence/plan-06, Worker watch tests |
| H-12 | partial | Worker cron checks with the tab closed, one deduped event per change, exactly one real encrypted push (e2e, stub push service); production cron checks evidenced | production push delivery owner-run |
| H-13 | partial | the alert opens source evidence, a fresh browser recheck, then the provider's own window; Cancel stores nothing else; unknown is locked, no retry (server 409) | e2e watches.spec; production confirm owner-run |
| H-14 | partial | the same watch is shown across the caller's chat, W3GENT's window, the Watches page ("Started from …") and activity; watches started elsewhere link to the workspace's site and capability records | e2e called-by.spec, watches.spec; full cross-pillar walkthrough in Plan 8 |
| H-15 | partial | start_watch shared only with exact listed origins (bridge + execute), consent card before W3GENT is contacted, the write in W3GENT's own window, nothing of the workspace reaches the caller's model, SSRF-guarded public route | e2e called-by.spec (not-allowed origin, stub-router log), Worker watch-external tests; full negative suite in Plan 8 |
| H-16 | not_started | | |
| H-17 | not_started | | |
| H-18 | not_started | | |
| H-19 | not_started | | |
| H-20 | not_started | | |
| H-21 | not_started | | |

## Hackathon acceptance tests

| Test | Status | Evidence / browser notes |
|---|---|---|
| HA-01 | not_started | |
| HA-02 | not_started | |
| HA-03 | not_started | |
| HA-04 | evidenced | W3GENT's agent consulted VoltParts after the runtime consent card; peer ran in this browser; no cookie or key at the partner | 05/06 screenshots, e2e isolation test |
| HA-05 | evidenced | distinct errors for CORS, bad manifest, wrong network name, invalid network, denied consent | e2e discover.spec |
| HA-06 | evidenced | graph elements traceable to declared files; labeled declared | 02 screenshot, graph tests |
| HA-07 | evidenced | trace shows origin, consent, start/end, tool calls and outcome; no prompts or keys stored | 03/04 screenshots, sanitizeSteps tests |
| HA-08 | evidenced | hosted link + isolated iframe on a third page show VoltParts' current public data; disallowed hosts can't frame it; revocation shows revoked and runs nothing | 01–04 screenshots, e2e reuse.spec |
| HA-09 | evidenced | production watch BAT-PXL7A-01 stock on VoltParts' declared feed, cadence every minute, typed condition; feeds only on the provider's own declared origin | docs/evidence/plan-06 |
| HA-10 | partial | e2e closes the only tab, changes the fixture shop's stock, the Worker cron creates one event and one real push | production run owner-run (README) |
| HA-11 | evidenced | dedupe key per change survives repeated runs and a forgotten baseline; overlapping runs push once (claim lease); stale shown after 3 cadences | Worker watch-run tests, e2e replay |
| HA-12 | partial | recheck shows provider and current value; confirm in the provider's window returns its reference; Cancel leaves nothing; unknown is never retried | e2e watches.spec; production confirm owner-run |
| HA-13 | partial | a watch started from Mendwell's chat keeps its provider and capability identity in W3GENT's app and alert | e2e called-by.spec, docs/evidence/plan-07 |
| HA-14 | partial | unauthorized caller origin refused, bad schema refused before any request, private-address provider refused before any fetch, unconfirmed write impossible (W3GENT's window) | bridge-actions/watch-external tests, e2e; the rest in Plan 8 |
| HA-15 | not_started | |
| HA-16 | not_started | |
| HA-17 | not_started | |
| HA-18 | not_started | |

## Track P carryovers

List H-P1/P features intentionally not implemented, with relevant master FR IDs. **Do not mark these verified.**

| Master FR | Deferred feature | Reason and dependency | Track P ticket |
|---|---|---|---|
| | | | |

## Daily session journal (append)

- Date:
- Task/Gate:
- Code changed:
- Tests run (actual results):
- Browser/URL evidence:
- Security negative test:
- What failed and why:
- Traceability/ADR updated:
- Next H-P0 dependency:

## H release verdict

**NOT READY** until historical official conformance, H-01–H-21 and HA-01–HA-18 tests, public site, actual independent provider results, security, source, screenshots, text, public under-2-minute entrant-narrated YouTube video and judge access are confirmed by evidence. No LLM statement of completion counts as evidence.

## First-party gates (doc 07)

| Gate | Status | Evidence |
|---|---|---|
| FP-01 Public publishing | evidenced | smoke-live.txt, check-partner.txt |
| FP-02 Real model | evidenced | production screenshot (free NVIDIA route) |
| FP-03 Meaningful delegation | evidenced | e2e trace + production trace (front_coordinator → network_specialist) |
| FP-04 Grounded local tool (read) | evidenced | website_get_workspace_state returns the same record as the Overview |
| FP-05 Consent and peer | evidenced | 05/06 screenshots; e2e consent tests |
| FP-06 Key isolation/private context | evidenced | e2e "partners never receive the cookie or a key"; conformance "no agent passes private context downstream" |
| FP-07 Safety failures | evidenced | e2e cycle, over-budget, denied origin; invalid network import |
| FP-08 to FP-10 | partial | Plans 3–7 evidence; Plan 8 remains |

## 2026-12-04: app header (branch feat/app-header)

Every /app page now has one header: site switcher, Search, Agent files, alerts, Ask agent. The sidebar lists pages only and gains Compare. "Ask W3GENT" is renamed "Ask agent". One fresh review; its findings (switcher on narrow phones, deep links under the header, popover fallback) fixed with tests in web/e2e/header.spec.ts. No gate status changes.

Deployed to production on 2026-12-04 (web only). Evidence: web/scripts/smoke-live.mjs, all checks passed; header, sidebar and Discover read on https://w3gent.vercel.app. 125 browser tests and the unit tests passed locally.

Header and sidebar joined into one frame with an expand button, and the square mark beside the site dropdown removed (owner request). 128 browser tests passed; deployed to production on 2026-12-04. No separate review for this follow-up.

## 2026-12-05: UI notes (branch feat/ui-polish)

Agent panel surfaces readable, W3GENT logo, New chat moved, site favicons read by W3GENT's server (GET /sites/:id/icon), a five-step skippable tutorial, and the landing's "See a live dashboard" link removed. One fresh review; its findings fixed. Deployed to production on 2026-12-05: Worker cee3e62a, web, VoltParts and Mendwell; both smoke-live scripts passed and the VoltParts icon came back through w3gent.vercel.app. 133 browser tests passed. No gate status changes.

## 2026-12-05: web functions moved to Singapore (branch perf/function-region)

web/vercel.json sets regions to sin1, next to the D1 database (APAC). Deployed; smoke-live passed. Median of 4 calls from the owner's machine (edge bom1), before → after: inbox 1599 → 317 ms, receipts 922 → 205, sites 1091 → 319, site detail 2312 → 306, watches 1075 → 320, workspace state 1059 → 224. Not measured from the US.

## 2026-12-05: one trip, first step (branch feat/one-trip, not deployed)

Measured: a free-model reply ended with `length` at the 1,024-token cap, and one question took 12 model calls. Raised the cap to 3,072 and the free limits to 120 per 10 minutes, 900 per IP a day and 9,000 per site a day (W3GENT and both shops). Agents are told to use forms only to collect missing details, and the shops no longer turn "would you like me to…" into a Yes / Not now card. Unit tests pass. Reliability after the change is not yet measured. The trip page is not built.

Deployed 2026-12-05 (w3gent-api dcd57e11, w3gent-voltparts-api a5d6efd2, w3gent-mendwell-api f158e113, web, both shop sites); both smoke checks passed. Ten live runs of the two-shop question: 5 full answers (24-39 s), 5 not: the agent claimed a shop had to be imported first, or the query timed out. No unwanted forms in any run. A fix to the specialist's instructions is committed, not deployed.

Partner fix deployed 2026-12-05 (web). Ten live runs on a fresh page: 10 of 10 full answers from both shops, 21-78 s (median about 40), no booking card. An earlier first run after the deploy opened a Mendwell booking card although the question said not to book (nothing was booked: the card needs a click), and left unanswered it blocked the next messages, even after "New chat". Both are open.

## 2026-12-05: trip page (branch feat/trip-page, not deployed)

/app/trip: connect, check, ask both shops, wait for the real sold-out screen, book, reuse. Agents are told never to book unless asked. One fresh review; its findings fixed. The trip has not been run end to end against the live shops.

Deployed 2026-12-05 (w3gent-api 34781bc6, web, both shop sites); both smoke checks passed. Run once on production: both shops connected, 9 of 9 file checks each, public data read (screen 0 in stock, ₹2,490; next slot in 1 day), the agents answered from both shops in 43 s, a wait on SCR-PXL7A-01 started, and the booking request listed Mendwell's free times and asked which (63 s). Not run: the booking window and receipt, the alert (needs a real restock), and step 6.

## 2026-12-05: fixes from the owner's chat test (branch feat/trip-page, not deployed)

A chat will not do the same booking or reservation twice; Decline is not asked again in that turn and is reported as not allowed; chat bookings with the shop's check link are kept in Receipts ("Made in the agent chat"); agents are told to state only what shops return and to ask one question at a time; the wait screen no longer calls the real screen "demo". The consent card already offers "Always allow". Not yet tried live.

Deployed 2026-12-07 (w3gent-api a5e0e9cf, web); smoke-live passed. Live decline test: the shop was asked once, but the agent still claimed it was not imported. The refusal is now stated by the app's own code; committed, not deployed. The double-booking guard and chat receipts are not tried live (they need the shop's window).

Deployed 2026-12-07 (web); smoke-live passed, 135 browser tests passed. Live: "tomorrow" resolved to 2026-12-08, and after Decline the app said the shop was not contacted (asked once).

## 2026-12-07: owner's second chat test

Verified on the servers: VP-8C0EAF92 and MW-7416FC36 are real and were kept in Receipts as chat bookings. The agent later called them not real. Fix: the app tells the agent which references were confirmed in this chat. A second "Continue?" card in the shops' flow.js is removed. Committed, not deployed.

## 2026-12-07: UI when needed, warmer voice, restock watch from chat (not deployed)

Agents first decide whether a reply needs UI; the app adds time choices only when free times are unambiguous and drops yes/no-only cards. The chat can watch a shop's number without importing it, takes item keys from the shop's feed, and says so instead of starting when it is already available. One fresh review; findings fixed. 135 browser and all unit tests pass. How the free model behaves is not yet measured.

Deployed 2026-12-07 (w3gent-api 6b94e4a3, web, both shops); both smoke checks passed on retry. Eight live sentences: no UI appeared at all; VoltParts was twice called not imported; no watch was started. Cause of the missing UI: the model writes forms as {type, fields[]}, which the runtime rejects. A translator for that shape and clearer partner rules are committed (135 browser and all unit tests pass), not deployed.

Redeployed 2026-12-07 (web). Same eight sentences: still no UI, and Mendwell or VoltParts was called missing in 3 of 8. Traced: W3GENT's front agent had all workspace tools and answered with them itself, never reaching the specialist that talks to the shops. Fix (the front agent gets no workspace tools) committed; 135 browser and all unit tests pass; not deployed.

2026-12-07: front-agent fix deployed. Pickers built from what a site returned (free times, services, quantities within stock, a restock watch when sold out), shown only when the person is choosing; 135 browser and all unit tests pass; not deployed.
Live after the front-agent fix: stock, booking, comparison and watch sentences all reached the shops (4 of 4); the watch got as far as W3GENT's confirmation with the right SKU (SCR-PXL7A-01), where the test cancelled it.

Pickers deployed 2026-12-07; smoke-live passed on retry. Eight live sentences, one run each: UI appeared for free times, booking a repair (form), buying when sold out (restock choice) and when in stock (quantities); facts, thanks, comparison and a yes/no service question stayed plain text. The comparison took 216 s (the test tab was in the background) and returned no repair cost.

## 2026-12-08: keep the runtime's chat (not deployed)

The own chat screen was dropped before commit. Prompts shortened (about 500 to 900 characters each), token estimates and the actions list hidden, consent cards compact (destination and request still shown before the choice), choices drawn side by side, Hinglish slot questions covered. 135 browser and all unit tests pass. Not yet checked live.

Deployed 2026-12-08 (web). 16 live chat cases: 12 passed in the first run, 3 failed on our own limit of 120 AI calls per 10 minutes and passed on rerun (15 of 16); the comparison answers as text, not a card. Shorter buttons and the permission card colour are committed, not deployed.

2026-12-08: replies no longer repeat the buttons or print item codes; free AI limit 300 calls per IP per 10 minutes (900 a day). Unit and chat browser tests pass; deployed. Not re-run live at the owner's request.

2026-12-08: the UI-drawing tool and its instructions go only to the front agent; the date is attached to tools that take one and words like "tomorrow" are resolved in code (no longer typed into messages); partner shops are named and their addresses looked up in code. 135 browser and all unit tests pass. Not deployed; speed not re-measured.

Deployed 2026-12-08; smoke-live passed. Live timings, one run each: stock question 19 s / 6 calls → 17 s / 7 calls; free times 43 s / 10 calls → 23 s / 8 calls. "Tomorrow" resolved to 9 Dec with the picker. The reply wrote times as 9:30 AM, so those lines were not removed from the text.

## Research session, 8 Dec 2026 (no code changed)

Researched which tools to share; local report in reports/ (not committed, repo is public). Proposed order, not yet approved: chat reaches any site the visitor adds; share the runtime fixes; watch public numbers on shops with no W3GENT file. Public listing waits for the owner's full testing. No gate changed.

## Open 1: the chat reaches sites the visitor chose, 8 Dec 2026 (branch feat/open-1-chat-sites, deployed to production, merged to main in #28)

A site in the workspace can be switched to "Use in chat" (up to 3, kept in this browser). The network specialist may then ask it, each time after the visitor allows it on a card that shows the whole request; "Always allow" is not offered for these sites. A change by a chosen site is confirmed on W3GENT's page first. VoltParts and Mendwell work as before. Tests: root 8, Worker 469, web 384; browser chat-sites, called-by and discover 34/34; full browser run 137/138 before the review fixes (dashboard.spec timed out once at "Add site", passed 2/2 alone). Fresh review: 0 critical, 2 important and 2 re-graded minors fixed; 5 minors deferred. Deployed with the owner's OK (dpl_8qKgBUbKyo8PG6aYvnubkr2GTn6Q; rollback dpl_3NPG3macv9QZraAasMsDy1jmyQtX). The live trial found the front agent didn't know about chosen sites, fixed in 455b741 and redeployed. Then all 10 listed outside sites answered a read-only question: 9 in full, and Harborlight said it couldn't. One first try lost its answer to an empty free-model reply and passed on retry. Evidence: docs/evidence/open-1/README.md. No gate changed.

## Open 2: shared runtime fixes, 8 Dec 2026 (branch feat/open-2-runtime-fixes, stacked on Open 1; deployed with Open 3, merged in #29)

`community/runtime-fixes/` lets any site on the official runtime apply W3GENT's generic fixes with one command (`node apply.mjs <runtime-dir> [--utc-offset 330]`): no repeated write, a Decline stays declined and is told truthfully, loose UI from small models repaired, "tomorrow" becomes a date, and a site's own writes shown to the visitor before they run (a partner's write is still confirmed in its own window). It refuses, and changes nothing, on any runtime but the pinned d6d1591 (checked: upstream main 7fe6586 is refused). W3GENT's build applies it first, then its own edits; a committed copy in web/agent/runtime-fixes is checked identical by a test, because the deploy uploads only web/. Two upstream pull request drafts (raw provider errors, issue #130; a site's own writes run unshown) are in docs/outreach/upstream-fixes.md, not sent. Tests: root 16, Worker 469, web 385 unchanged. No gate changed.

## Research session 2, 8 Dec 2026 (no code changed)
- Suggested, not approved: (1) upstream fixes for challenge issues #130 and #164 (open, no PR seen); (2) hosted notice board that publishes a watchable feed for groups with no website; (3) deadline alerts on top of (2).
- Dropped: chat accessibility (#135 already has open PR #137), agent replay test tool (outside tools exist).
- Demand for (2) and (3) is not proven by any survey found.

## Open 3: watch a shop that published no W3GENT file, 8 Dec 2026 (branch feat/open-3-shop-watches, stacked on Open 2; deployed to production with Open 2, merged in #30)

On Watches, a person pastes a WooCommerce product page and watches its price or whether it's back in stock. W3GENT's server reads only that one product from the shop's public Store API, every 15 minutes or every hour. The preview shows the product name and the price now, with the shop's currency and decimals ("USD 15.00"). Cards, alerts and pushes say "Not declared by this shop" and "No receipt: you finish on the shop's page." An alert links to the shop's own page and offers no action. W3GENT refuses products with options or price ranges, anything it can't read clearly, and any shop that publishes its own file (that shop is watched through its file instead). A product only on backorder doesn't count as in stock. A product removed or closed later makes the watch stale, never a false alert. A shop can ask to be blocked (BLOCKED_SHOP_ORIGINS), and its watches are then withdrawn. Each workspace can watch at most 5 shop products. Real-shop check: 4 of 5 public shops usable (docs/evidence/open-3/README.md). Migration 0019 adds source, page_url, item_name, currency and minor_unit. Tests: root 17, Worker 494, web 387; browser suite 140/140 after the review fixes. Fresh review: 0 critical; 2 important and 1 re-graded minor (backorder) fixed with tests that failed first; 7 minors deferred. No gate changed.
Deployed with the owner's OK: D1 migration 0019 applied remotely; Worker w3gent-api version a7a3decb (rollback 46190a1a); web dpl_EHreTMv7GEzrH2jwmQxg4eJfF1Q7 (rollback dpl_8qKgBUbKyo8PG6aYvnubkr2GTn6Q). Live check: a preview of a real WooCommerce product (nalgene.com, four-wheeling-sticker) showed "Four Wheeling Sticker", "Now: USD 5.00" and the label; no watch was started.
Merged with the owner's OK, top of the stack first: #30 into Open 2, #29 into Open 1, #28 into main (890c8c0); CI green before each merge (one chat-sites browser flake on a docs-only commit passed on rerun). main is identical to what's deployed; the merge started no new deploy.

## Research session 3: MCP Events, 9 Dec 2026 (no code changed)
- SEP-3415 is Final (11 Nov) and the extension is Beta. It needs protocol 2026-07-28, which `/mcp` already speaks. Clients listed in the official matrix: ChatGPT and three others take webhooks, fast-agent poll and push, OpenCode and Docker Agent push. The Claude clients and Cursor aren't listed. The TypeScript and Python SDK support is unreleased.
- No entrant publishes events or asks for them. The spec lists event-based agents as §7 work.
- Suggested, not approved: `events/list` and `events/poll` from declared feeds with no login, plus "new item" and "item changed". Push and webhooks wait (webhooks need authenticated MCP). Local report: reports/MCP Events research.md (not committed). No gate changed.

## Events design and plan, 9 Dec 2026 (no code changed)
The owner approved the W3GENT Events design (docs/superpowers/specs/2026-12-09-w3gent-events-design.md). The choices:
- the audience is real agent builders;
- `events/list` and `events/poll` with no sign-in, plus webhooks;
- sign-in by API keys plus OAuth approved by the browser workspace (ChatGPT accepts only OAuth or no auth), with no accounts;
- feeds fetched only while someone is listening, one shared log per feed;
- push left out.
A builder check raised 4 questions, settled as marked calls. Plan: docs/superpowers/plans/2026-12-09-w3gent-events.md (8 tasks). Nothing built. No gate changed.

## Events built, 9 Dec 2026 (branch feat/events, merged in #32, deployed)
Built all 8 plan tasks: feeds from listed sites' declarations, a shared log per feed, `events/list` and `events/poll` with no sign-in, webhooks signed with Standard Webhooks behind API keys or OAuth approved by the workspace, Settings, Developer access, the OAuth approve page, Docs, ops counts and adoption counts.
Evidence: docs/evidence/plan-events/README.md. Local only: a poll, a 401 with the sign-in pointer, a subscription with a key, and a signed challenge and event at a local receiver. `npm test` is green, and e2e/events.spec.ts passes 4/4.
A fresh whole-branch review found 0 Critical and 6 Important issues, all fixed test-first: silent misses on a pruned or rebuilt log, a fair and resilient webhook queue, bounded writes per fetch, and limits on subscribe challenges. The 11 minors were then fixed too, each test-first: a refresh retry grace, single-use codes, browser CORS for keys, any-case Bearer, a guarded next_seq, a mass removal needing a second fetch, two bad declaration reads before ending, renewal rules, the redirect reason, closed response bodies and parallel subscribes. Suite: 17/573/396; e2e/events.spec.ts passes 4/4; the local evidence still passes.
Merged #32 (0d1132c) and deployed with the owner's OK:
- D1 migration 0020 applied remotely.
- Worker secrets EVENTS_CURSOR_KEY and EVENTS_STORE_KEY set (random, never written to a file).
- Worker w3gent-api version 3d44fe7c (rollback c2267e99).
- Web dpl_7BTA7r2QFH7A8bCyRyiry3onepMk. It was built from feat/events 348ab93, which has the same tree as main. Vercel blocked main's GitHub merge commit because its author is GitHub's noreply address.
Live check on w3gent.vercel.app:
- server/discover advertises io.modelcontextprotocol/events;
- both OAuth metadata files answer, with scope "events";
- /oauth/register refuses an http redirect;
- /oauth/authorize loads.
events/list is empty: production has no public listings yet (0 rows), so there are no feeds. A site appears within an hour of being listed.
Not done: listing a site, and the ChatGPT test. No gate changed.

## Events live test, 12 Dec 2026
- The owner verified and listed VoltParts and Mendwell, using the new four-step ownership card (#34). The verify lines were published on both sites (#35 for Mendwell).
- Production `events/list` shows VoltParts' feed. A poll works with no sign-in, and an unsigned subscribe gets 401 with the OAuth pointer.
- ChatGPT connected through OAuth (one live credential).
- In chat, ChatGPT used W3GENT's tools correctly, but never the Events methods. Chat clients need the events offered as tools too.
- Fix (not deployed yet): Events is also offered as four MCP tools (list_events, poll_events, subscribe_webhook, unsubscribe_webhook), with the same limits and sign-in. Tests: 17/577/398.
- Evidence: docs/evidence/plan-events/live-2026-12-12.md. No gate changed.
- 14 Dec: Events tools deployed (#36; worker 28d7a11b). In a new chat, ChatGPT called list_events (both sites' events) and poll_events (VoltParts: 0 changes, which is correct). Production D1 confirms both calls arrived. Still to show: a real change arriving.
- 14 Dec: removed the leftover demo restock and practice parts (agreed 5 Dec, still in code): no restock button or route in W3GENT, no restock route in VoltParts' backend or site proxy, and no DEMO- parts in VoltParts' public feed. The front door's part wait is now the real sold-out Pixel 7a battery (BAT-PXL7A-01), which only VoltParts' own admin restocks. Tests: 17/575/398, provider sites 166; wait and trip browser tests pass. Not deployed.
- 14 Dec: live two-site check. The owner set BAT-PXL7A-01 stock from 0 to 5 in VoltParts' own admin; W3GENT logged item.changed (0 -> 5, revision 7 -> 8) at 07:25:34Z, and ChatGPT's poll_events showed it. The first poll after the change was empty because nobody had listened since 07:13. Fix (not deployed): a poll now reads a due feed itself (never sooner than the site's min_poll), so a fresh change shows on the first ask.
- 14 Dec: webhook delivery proven live. The sample receiver (examples/events-webhook-receiver) subscribed with the owner's API key and passed the signed challenge. A real admin stock change (BAT-PXL7A-01, 5 -> 2) was delivered signed in 1 s and answered 204. Events is marked done in PRIORITIES with this evidence.
- 14 Dec: both shops' admin passwords had been dashboard Text variables and were removed by a deploy (keep_vars = false). They are now Secrets set with provider-sites/set-admin-password.ps1 (the owner confirmed sign-in OK on both). Shop deploys go through backend-worker/scripts/deploy.mjs, which refuses to deploy when an admin Secret is missing.
- 14 Dec: differentiators 1 (Who's waiting), 2 (installable inbox) and 6 (receipts wallet) were built and deployed on 3 Dec in O2 (#11), but PRIORITIES never said so. Their lines now say built, with the owner's live checks still pending. All three routes answer 200 live today.
- 14 Dec: live checks. Who's waiting shows counts in VoltParts' admin. The receipts wallet works end to end: alert, reservation VP-FAB3CBCB, "Provider confirms: reserved", export. The inbox installs and works offline in Chromium as Android. Still the owner's: a real Android install and push. Evidence: docs/evidence/plan-o2/live-checks-2026-12-14.md.

## Plan 8 step 1: Stage 1 page check, 17 Dec 2026 (branch feat/plan8-stage1, not merged or deployed)
- Research note: docs/research/2026-12-17-plan-8-research.md (official check, runtime gap, organisers' answers).
- Owner's choice: w3gent.vercel.app opens the product (/ → /app, temporary redirect). The landing page moved to /about, linked as "About W3GENT" at the foot of the sidebar.
- The chat is findable by the official check: Ask agent names its panel (aria-controls="ask-panel", aria-expanded), the chat box and Send carry data-agent-check="input" / "send" (patch-chat.mjs), and the first-visit tutorial steps aside while Ask agent is open.
- Official check (agentic-web 295c757, no Otari key, --local-site, http://localhost:4100/): before, FAIL P1 page.runs (it could type 1 time in 4). After: the check types and gets answers on every turn, and P1 is WARN only because no key was set; P5 and P6 PASS.
- Still FAIL: P3 page.grounded. Our helper agents get their site tools implicitly, and the check only counts tools an agent lists. Listing them (website_<action> plus a toolbox entry) needs the newer official build tool: the pinned one (d6d1591) refuses it. This is fixed by Plan 8 step 2, the runtime update.
- Tests: npm test 25/582/420; e2e stage1, foundation, dashboard, refine-shell, refine-a11y 29 passed, 1 skipped (the official-check test, which runs only with STAGE1_CHECK set).
- No gate changed.

## Plan 8 step 2: runtime update to 295c757, 17 Dec 2026 (branch feat/plan8-stage1, not merged or deployed)
- Pin d6d1591 → 295c757 (agentic-web main, 16 Dec; 268 commits, including the key-in-error security fix 0d81292) in W3GENT, VoltParts, Mendwell, community/runtime-fixes and NOTICE.
- Patches ported, never by editing copied files: 4 anchors in community/runtime-fixes (copied to web), 4 in patch-chat.mjs, 1 in the shops' shared patch-runtime.mjs (synced to both).
- The new build requires each agent to list its site tools. W3GENT: network_specialist 9, capability_specialist 4, watch_specialist 9 (taken from each agent's instructions; together all 21 agentTools); the front agent lists none. VoltParts and Mendwell: the main agent lists all 5; the helper agent lists only the reads.
- Live test fixes for the new runtime: the reply now comes as { result, slyData }, and running out of steps now throws "used all N of its steps" (over_budget). With a visitor key the runtime now calls the manifest's BYOK router (Otari), so that test routes Otari to the stub model.
- Official check, local (agentic-web 295c757, no key, --local-site): Result PASS. P3 PASS (website_list_capabilities offered to capability_specialist, called, result returned); P4 checks the irreversible publish_share, revoke_share and save_connection with a dialog first. WARNs are local http, no key, and P4 not reaching activate_watch/pause_watch. Report: docs/evidence/plan8/stage1-local-2026-12-17.txt.
- Tests: npm test 25/582/423; provider-sites 168/168; e2e 193 passed + wait.spec 21/21 (3 repeats, after a visible-filter fix for a phone-layout race), 1 skipped.
- Not yet: production run with the owner's Otari key; deploy of the shop sites and W3GENT together. No gate changed.
- Deployed 17 Dec from feat/plan8-stage1 (PR #42, not merged yet): VoltParts dpl_EKNyYkMVu2iK2ENQwRWhEP9trNd5, Mendwell dpl_BWnCNLJNVmWxZsVTCHrWDAErM5GH, W3GENT web dpl_3ha7vpGuXwUL8H3MbBUFPcz6dUq8. Worker unchanged.
- Live: / → /app (307), /about 200, the network lists each helper's site tools, the chat marks are served, and both shops serve the new runtime.
- Official check on production (agentic-web 295c757, no key): W3GENT, VoltParts and Mendwell each Result PASS. The only WARNs: P1 (no key, so a visitor key stood in) and, for W3GENT, P4 (activate_watch and pause_watch not reached). Reports: docs/evidence/plan8/stage1-prod-*.txt.
- Owner still to do: run the check with their own Otari key (CONFORMANCE_OTARI_API_KEY) to confirm P2, the real model.

## Plan 8 fix: chat stays reachable through the whole official check, 17 Dec 2026 (branch fix/plan8-chat-reach)
- Owner's run with their key (production): every check passed but the result was FAIL, because the key is an Otari EU key (otk_v1_eu_) and the manifest's BYOK router is the global api.otari.ai, which refused it (421). The check needs a global Otari key in CONFORMANCE_OTARI_API_KEY.
- The full log also showed the check couldn't type into the chat in its no-key visit and in turn C, so P5 (partner) was never checked and P4 never reached the watch actions. Two causes: the agent panel's tabs didn't name the part they show (aria-controls), so after the check opened "AI model settings" it couldn't find its way back to the chat; and Escape on a "Review actions" dialog also closed the whole Ask panel.
- Fixes: each tab names its panel (role=tabpanel, aria-controls); Escape closes the Ask panel only when no dialog is open. Tests: e2e/stage1.spec.ts adds both (each failed first).
- Official check, local after the fix: Result PASS with P1–P6 all PASS (P4 reaches activate_watch, pause_watch and watch_provider; P5 PASS). Report: docs/evidence/plan8/stage1-local-2026-12-17-v2.txt.
- Tests: npm test 25/582/423; e2e 196 passed, 1 skipped.
- Merged as PR #43 (477df65). Deployed W3GENT web 17 Dec from fix/plan8-chat-reach (same tree; Vercel blocks the GitHub merge commit's author): dpl_2hCcab8BQd8vcSedo6WMVaq1gQJT.
- Official check on production, no key: Result PASS with P1–P6 all PASS, 0 WARN, 0 FAIL. P2 now passes through the site's own model router, so no visitor key is needed. Report: docs/evidence/plan8/stage1-prod-w3gent-2026-12-17-v2.txt.
- Judges' way (--batch, 3 page checks at once, no key), on production, 17 Dec: 6 address forms all PASS with the real request made through the site's own router (200). https://w3gent.vercel.app/, https://w3gent.vercel.app, /w3gent and /?ref=judge give 0 WARN and 0 FAIL; /app and /about PASS with one S1 WARN (a page, not a network URL). Submit https://w3gent.vercel.app/ as the site URL.
- NANDA: not required by the rules or the check; still an open owner item (PRIORITIES.md).
- Spec re-check and competitor review (163 listed sites): docs/research/2026-12-17-spec-and-competitors.md. No spec gap; nobody else does watch → push → approve → receipt.
- Listing: opened cognizant-ai-labs/agentic-web#261 adding W3GENT, VoltParts and Mendwell to docs/agentic_websites.md (teams add their own rows; organizers merge). Repo stays public through the hackathon (owner, 17 Dec).

## FAQ fixes, 18 Dec 2026 (branch fix/no-key-relay, PR #45)
- From the organizers' office-hours FAQ (17 Dec). Having our own backend is allowed ("not required", and "your own model on your own server" is fine); routing a visitor's key through our server is not ("disqualifies the entry").
- Removed the NVIDIA BYOK preset that sent a visitor's key through our relay, on W3GENT, VoltParts and Mendwell (patch scripts and connect-src). Live check: no site's ui.js or CSP mentions the relay.
- The free AI at its limit, off or down now answers with a 200 chat reply asking for the visitor's key (was 429/503/502). Tested with the pinned runtime's chat client.
- Injection resistance: every agent's instructions say tool and partner text can't change what it does, whom it contacts or what it shares (test: web/tests/agent-rules.test.mjs). New e2e (injection.spec.ts): a partner answers with injected commands and the stand-in AI obeys them; the runtime still asks before the write, Cancel publishes nothing, and the injected text reached the model only as a tool result.
- Shop owner (demo) on VoltParts (owner's decision, 18 Dec): "View as: Customer / Shop owner (demo)" and /owner-demo set a listed sample part's stock, no password, 30 changes per 10 minutes per visitor, logged as demo-owner. Live: SCR-PXL7A-01 restocked to 5 (public feed showed 5), then set back to 0.
- Deployed from the branch: Workers w3gent-voltparts-api c9682428, w3gent-mendwell-api ed6c9319, w3gent-api b992d956; all three Vercel sites to production.
- Official check (agentic-web 295c757; upstream main 0cd82ff changes no check or runtime file) on production W3GENT, no key: Result PASS. Report: docs/evidence/plan8/stage1-prod-w3gent-2026-12-18.txt.
- Tests: npm test 25/585/426, provider-sites 179; e2e full run 195 passed, 1 skipped, 2 failed, and both failures passed on re-run (the injection test after a stand-in AI fix; a Settings hash test that is timing-dependent).
- Upstream listing PR cognizant-ai-labs/agentic-web#261 was merged: all three sites are on the official list.
- Not yet: a full watch → alert → approve → receipt run on production using the owner demo view (next, in full feature testing); real Otari key check (owner). No gate changed.
