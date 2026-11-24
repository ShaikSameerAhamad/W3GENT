# W3GENT — Track H Delivery Plan, Dependencies and Stop/Go Gates

**Owner:** Solo founder + AI coding assistant. **Current planning start:** 20 November 2026. **Official deadline:** 11 January 2027, 16:00 UTC / 21:30 IST (do not plan to upload at the last minute). This plan is a proposed schedule, not a guarantee or a promise that AI coding limits will not interfere.

## Guiding strategy

Use ONE production-oriented W3GENT monorepo and release its first narrow working slice to the hackathon. Write code that Track P will preserve. Implement high-risk technical prerequisites *before* polishing marketing pages or building the full visual studio.

## Dependency chain

`Pin historical spec & runtime` → `W3GENT own conforming browser agents` → `Two real provider origins + persistence` → `Consent + peer call + trace` → `Published capability + reusable component` → `Durable watch + notification` → `Provider-origin approval + real receipt` → `Unified UX + conformance/security regression` → `Public submission`.

Failure anywhere before the arrow blocks the headline journey. Track P extensions should not be opened until the chain is proven.

## Milestone map

| Window | Main deliverables | Non-negotiable evidence | Go/no-go gate |
|---|---|---|---|
| **20–26 Nov 2026** | Read docs; archive Profile 0.2; upstream license/commit pin; separate repo; CI; deploy rough W3GENT first-party agent site; one grounded action | Actual public manifest & `.network.json`, browser runtime executes own agents/action, first security checks | **G0:** conforming foundation starts, no dashboard-only implementation |
| **27 Nov–3 Dec** | Two independent provider sites; simple backend persistence; real reads, provider-owned write and visible provider-side admin state adjustment; consented W3GENT peer call | Independent HTTPS origins; real data, approval, read-back and redacted peer trace | **G1:** cross-site behavior works live; no simulated interoperability |
| **4–10 Dec** | Exact URL import; focused graph; diagnostics; evidence views; capability metadata & first safe share/link | Browser tests of successful network import and 404/CORS/consent failure; real capability called from W3GENT | **G2:** core discover/verify path useful on its own |
| **11–17 Dec** | Reusable provider capability page/embed with security checks; watch source/condition persistence; initial worker | Third-page link/embed gets genuine source data, provider can revoke; watch persists after tab closes | **G3:** reuse + watch demonstrably real |
| **18–24 Dec** | Watch match/notification; fresh check; provider-origin write/receipt; end-to-end activity timeline | Actual owner-state change→one notification→user approval→persisted receipt; cancel does nothing | **G4:** single full story runs end to end |
| **25–31 Dec** | Security negative cases, baseline conformance, responsive design/accessibility, production deployment and judge flow | Repeated clean-browser runs, no exposed key, permission-denial tests, published artifacts | **G5:** demo-ready candidate, scope freeze |
| **1–7 Jan 2027** | Polishing, hardening, open-source docs, screenshots, two-minute narrated video, backup endpoints and public access test | Complete submission dry run, YouTube unlisted is insufficient—must be public, actual live site | **G6:** submission-ready; do not add features |
| **8–10 Jan 2027** | Final smoke tests, upload/submit with buffer, verify links/rights/availability | Devpost submission complete, URLs correct, public source and YouTube, no unstable dependency | **G7:** submitted before Jan 11; keep site up through Jan 18 |

If starting later, keep the **gate order** rather than pretending the calendar gives extra capacity. Judge-day stability is more valuable than last-minute extra features.

## Risk register and mitigation

| Risk | Early proof | Mitigation / honest fallback |
|---|---|---|
| Historical baseline differs from current runtime | Parse/build historical Profile 0.2 against pinned runtime and smoke tests | Archive historical text, run both old and newer tests, record extension differences; never silently assume current Profile 0.3 is rules baseline |
| Browser CORS, remote load and provider bridge fail | Three separate deployed origins by G1 | Use official site-owned bridge and documented consent; decline unsupported actions, don't proxy CORS to claim interoperability |
| Cross-origin write cannot safely complete | Provider-owned window & database test by G1 | Prefer a narrow public workshop RSVP-like reservation with local demo data and explicit provider confirmation; never accept a fake success |
| 7-week solo workload exceeds capacity | Weekly H-P0 burndown and gate check | Cut H-P1 first, simplify rich UI, focus on one watch type, one capability, one readable graph; maintain all mandatory conformance/security |
| Claude Pro limits or model changes | Run tests and commit at each working session | Small slices; use existing tests while model unavailable; never depend on a single multi-hour generated patch |
| Free judge inference unavailable or abused | Anonymous clean-browser inference demo before G5 | Offer time-limited quota-protected sponsor/free credits or permitted hosted key proxy with abuse controls; if impossible, assess rule compliance and document actual access constraint rather than claim unrestricted experience |
| Alert delays/duplicates or stale data | Close-tab and worker-restart tests | Persist cursors, deduplicate by match transition, support backoff; always recheck on action |
| Security/licensing | Source/license inventory in week 1 | Use vendor terms and attribution; publish original contributions separately from vendor code; fix any key/PII leak before demo |
| Scope creep | Track H gate matrix | Feature freeze at G5; all enhancements go into Track P backlog |
| Deployment outage | Rehearsed rollback, uptime check | Keep stable version at judged URL and check throughout judging period |

## Working rhythm for one person and Claude Code

- Start a session: `00_START_HERE.md` → `10_ONE_GOAL_TWO_TRACKS.md` → current `TRACK_H_STATUS.md` → relevant spec section and tests. Avoid re-reading every giant document on each prompt if the assistant has already indexed it; keep traceability.
- Select one `H-P0` ticket tied to a visible outcome. Implement with real errors and permissions. Prefer tasks completable and testable in a single session.
- End: typecheck/lint/tests + browser test if applicable + screenshots/logs + record passed/failed gates + update `TRACK_H_STATUS.md`, `IMPLEMENTATION_STATUS.md` and FR tracker + commit.
- Weekly: test the whole current user story from a fresh browser session on separate origins; triage `H-P0` failures before starting new `H-P1` work.
- Avoid generating new architecture every session. Make small ADRs to record technical changes, keeping the product contract stable.

## Stop/Go decisions

- **At G1:** If actual third-party peer loading fails, stop feature expansion and solve cross-origin basics before building a studio.
- **At G3:** If reusable capability isn't real, do not introduce a larger catalog; keep one working shareable capability.
- **At G4:** If the watch-to-action flow is blocked by provider constraints, change the provider example or reduce condition complexity; do not replace actual results with hardcoded JSON.
- **At G5:** Feature freeze. Unfinished advanced features are moved to Track P, not shipped as working controls.
- **After submission:** Preserve release tag and public availability; then continue Track P in the same codebase. Follow rules on edits to submission after deadline.

## Time and resource assumptions

This is an **aggressive 7-week hackathon delivery plan**, not the estimate for the complete product. Feasibility depends on focused working hours, upstream behavior, existing demos, LLM limits and deployment stability. Reduce optional features immediately when acceptance gates slip. No estimate is a promise of winning.
