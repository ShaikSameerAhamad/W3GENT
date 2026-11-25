# W3GENT — Track H Status

**Status:** G2 passed (24 Nov 2026). Update after every working session. Don't mark any gate passed without evidence. This tracker covers the hackathon release only, not full product v1.

## Current build snapshot

- Current G gate: G2 passed (Plan 2 discover/verify/connect live, 24 Nov 2026). Plan 3 Trust live 24 Nov (trust card, ownership proof, change review, per-site §6 conformance report, shareable reports, model warning): docs/evidence/plan-03. Plan 4 Open discovery live 25 Nov (open index with no ranking, index.json CC0, list your site with verified owners and a daily recheck, compare across sites, agent search, Otari and NANDA): docs/evidence/plan-04. Plan 5 Reuse live 25 Nov (provider declarations, capability records, share links and embeds on a separate origin, revocation, provider-window writes, agent share actions): docs/evidence/plan-05. Next: G3's watch source (Plan 6)
- Build/commit SHA: see `git log`
- W3GENT public URL: https://w3gent.vercel.app
- Provider A HTTPS URL: https://voltparts-agentic.vercel.app (VoltParts, parts and stock)
- Provider B HTTPS URL: https://mendwell-agentic.vercel.app (Mendwell, repair slots)
- Submission status: draft/not submitted
- Last clean browser end-to-end test: 25 Nov 2026, production, docs/evidence/plan-05
- Last security scan/test: never
- Current blocker and next dependency: Plan 6 (watches) per docs/superpowers/plans/PRIORITIES.md
- Spec baseline: MVP Profile 0.2/0.3, both accepted for Stage One per organizers (agentic-web discussion #54)

## Weekly release gates

| Gate | Target | Status | Evidence URL / command / trace | Blocker or owner |
|---|---|---|---|---|
| G0 | historical baseline pin, first-party conforming site | passed | docs/evidence/plan-01; spec 0.2/0.3 ruling in discussion #54 | |
| G1 | two independent persisted providers, working consented peer | passed | docs/evidence/plan-02 (05/06) | |
| G2 | URL import, graph, real diagnostics | passed | docs/evidence/plan-02 | |
| G3 | approved capability reuse and persistent watch source | partial | reuse: docs/evidence/plan-05 (embed on w3gent-embed-test.vercel.app, revocation); watch source: Plan 6 | |
| G4 | match notification, recheck, provider-origin write & receipt | not_started | | |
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
| H-11 | not_started | | |
| H-12 | not_started | | |
| H-13 | not_started | | |
| H-14 | not_started | | |
| H-15 | not_started | | |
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
| HA-09 | not_started | |
| HA-10 | not_started | |
| HA-11 | not_started | |
| HA-12 | not_started | |
| HA-13 | not_started | |
| HA-14 | not_started | |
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
| FP-08 to FP-10 | partial | Plans 3–6 |
