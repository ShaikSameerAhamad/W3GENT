# W3GENT — AI Coding Tool Operating Instructions

> **MANDATORY v1.4 release strategy:** ONE W3GENT product, TWO tracks. **Current priority: Track H hackathon release**, H-01–H-21 / HA-01–HA-18; **Track P full SaaS** follows in the same repo. Read `10_ONE_GOAL_TWO_TRACKS.md`, `11_HACKATHON_RELEASE_SCOPE.md`, `12_HACKATHON_DELIVERY_PLAN.md`, `13_HACKATHON_DEMO_AND_SUBMISSION.md`, `14_AFTER_HACKATHON_PRODUCT_CONTINUATION.md`. Do not interpret the master spec's full FRs as features that must all ship by January 11. Read the long-term requirements for compatibility, but scope work to the hackathon gates until submitted.

**Product scope lock (20 November 2026):** Read `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`. Auto-converting client-owned ordinary websites by crawling URL/source, auto-generating their integrated agent actions or one-click CMS deployment is future scope, **not a task or release gate**. Continue first-party W3GENT agentic-site conformance and all three existing core functionality areas.


> **First task is non-negotiable:** W3GENT's own conforming first-party browser agent network with real site actions. Read `07_FIRST_PARTY_AGENTIC_WEBSITE_REQUIREMENTS.md` and do not treat a dashboard containing AI utilities as an agentic website. The FP-01–FP-10 checks are release blockers.


This file is an implementation discipline contract for Claude Code, Codex or another coding assistant. Use with master spec; do not ask user to repeat decisions already made.

## First prompt to coding agent (v1.4 authoritative version)

> You are the lead engineer of **W3GENT — The Agentic Web Engine**. We have **ONE product and TWO tracks**: **Track H** = an independently complete hackathon release by **11 Jan 2027 16:00 UTC**; **Track P** = the full long-term SaaS in the same repo. Read `00_START_HERE.md`, `10_ONE_GOAL_TWO_TRACKS.md`, `11_HACKATHON_RELEASE_SCOPE.md`, `12_HACKATHON_DELIVERY_PLAN.md`, `13_HACKATHON_DEMO_AND_SUBMISSION.md`, `14_AFTER_HACKATHON_PRODUCT_CONTINUATION.md` and master specification. Never split this product into three apps or build automatic client website agentification now. **Prioritize the H-P0 gates and the vertical slice.**
>
> First pin the historical Cognizant submission-start profile (Profile 0.2 candidate, `fd872b9221aeb8ff762b75a5badbf84b23c133cc`) and the actual compatible browser runtime; record SHA/licenses and baseline conformance evidence. Build W3GENT as a real first-party agentic website: publish its manifest/network, run its own coordinator/specialist and real site actions in the browser, expose a safe usable inference path for judges. Deploy two independent conforming provider sites with persistent data. Then implement real consented peer import, truthful graph/diagnostics, one authorized capability embed/share surface, one durable public watch, one notification and explicit provider-origin write with a real receipt. Prove each with negative tests; do not simulate successful writes or cache hits.
>
> Use the full W3GENT master FRs as the **Track P target**, not a hackathon completion checklist. Keep H status (`TRACK_H_STATUS.md`), master traceability (`REQUIREMENTS_TRACEABILITY.md`), `IMPLEMENTATION_STATUS.md`, upstream compatibility and ADRs up to date, with real test commands/evidence and known blockers. Make no unapproved product-scope change. **Start with G0; stop expanding if a gate fails.**

## At the start of EACH implementation session

1. Read `TRACK_H_STATUS.md` (create from `TRACK_H_STATUS_TEMPLATE.md` if absent), `IMPLEMENTATION_STATUS.md`, `REQUIREMENTS_TRACEABILITY.md`, latest ADRs and current Git diff/status. Do not start from an imagined clean project.
2. Until submission: pick the smallest **H-P0** task that advances the current G0–G7 gate. H-P1 only after critical gates. After submission: use Stage A–E / full Track P backlog.
3. Check whether upstream behavior changed before upgrading; do not silently update pinned runtime.
4. State: task ID, affected FRs, files expected to change, acceptance/negative tests.
5. Implement, run tests, inspect actual browser/UI behavior when relevant, update docs and traceability.
6. Report exact commands/results, schema migration and security implications, blockers and next dependent ticket. No unverified completion claims.

## Required output after every task

```text
Track: H-P0 / Gate G2; Ticket: H2 (B03 subset) / affected FRs: FR-010...FR-016
Code: <file list and rationale>
Data/API changes: <migrations, schema versions, auth changes>
Tests: <commands and real passed/failed counts>
Browser evidence: <route, origin, steps, screenshots or trace IDs>
Security boundary checked: <what data crossed which origin>
Remaining failures: <honest list>
H gate and evidence updated in TRACK_H_STATUS.md: yes/no
Traceability updated: yes/no
```

## Change control

- For proposed engineering defaults, create an ADR: context, options, trade-offs, choice, security impact and acceptance tests. Not every minor formatting choice needs an ADR.
- For a product-level change (removing feature family, switching from browser execution to server agents, changing brand, downgrading confirmed integration), DO NOT silently do it; flag as a founder decision.
- If a third-party integration cannot be implemented from supported APIs, capture exact issue/response and build documented degrade/fallback. An adapter stub with `unavailable` is allowed during development but cannot count as feature completion.
- Never create duplicate independent databases or authentication systems for the three feature groups. Shared canonical provider/network/capability IDs must be used across all flows.

## Delegating coding tasks to specialized agents

Separate tasks by bounded responsibility while maintaining same codebase and shared contracts: upstream compatibility/research, backend/data authorization, browser runtime and action bridges, UI and accessibility, provider SDK/fixtures, tests/security. Every PR must merge against same requirement traceability and shared types. Security reviewer must inspect changes touching keys, origin policies, writes, polling and receipts. Agents must not change architectural assumptions without ADR.

## Stop conditions that need immediate correction

- Credentials appear in source or traces; private user fields appear in worker feed; remote writes execute without provider confirmation.
- Published network parses only via a bespoke W3GENT-only parser, not supported reference protocol.
- Model text is used as the success receipt.
- UI “connected” status shown because an endpoint responded but browser runtime cannot execute it.
- Watch runner requires a tab to stay open.
- Feature works only because a local mock is falsely presented as an independent provider.

## Distinct finish lines

**Track H:** working public conforming agentic website + HA-01–HA-18 + submission artifacts. Full master FR completion is **not** required for this milestone, but no real/required feature can be faked. **Track P:** full verified product/FR scope, implemented subsequently. The long-term goal is unchanged.

## What final output should look like

A reproducible open-source monorepo with public W3GENT conforming website, production-mode backend & durable watcher, at least two independent provider sites, typed SDK packages, cross-origin consent/approval, CRUSE review, deterministic and live-browser tests, released documentation, evidence for every requirement and honest limitations. The UI should feel like one coherent high-quality product rather than three dashboards.
