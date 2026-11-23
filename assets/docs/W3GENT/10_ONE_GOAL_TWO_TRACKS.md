# W3GENT — ONE Product, TWO Development Tracks (Decision Record v1.4)

**Status:** Founder-approved strategy as of 20 November 2026. **Priority:** Read this immediately after `00_START_HERE.md`, before choosing implementation tasks. **Applies to:** every product plan, coding agent, UI screen, test plan and release claim.

## 1. One goal

Build **W3GENT — The Agentic Web Engine**: an open-source, accessible, genuinely useful platform that makes already-agentic websites discoverable, connectable, testable, capable of publishing/reusing approved actions, and useful for monitoring public conditions and following up with user-approved operations.

We want a product developers and website operators would actually use, maintain and recommend. **Hackathon participation is an early release milestone and distribution opportunity, not a different product, a different codebase or a substitute for product quality.** Neither winning nor completion of the full SaaS is guaranteed.

One brand, one core data model, one policy and consent layer, one design system, one application codebase (monorepo is acceptable), one first-party conforming agent network, one public identity. Shared modules underpin both releases.

## 2. Track H — Hackathon Release (small, complete, independently useful)

**Objective:** Deliver a public, original, demonstrably conforming W3GENT agentic website that completes one compelling, real user journey and shows a meaningful slice of EACH of the three product pillars. The released experience must be understandable, useful and reliable on its own. It must not advertise unimplemented SaaS functionality as functional.

**Timebox:** Submit before **11 January 2027, 16:00 UTC / 21:30 IST** (official Devpost rules; leave ample buffer). Judges evaluate conformance first, then technology, design, impact and idea at equal weight. `11_HACKATHON_RELEASE_SCOPE.md`, `12_HACKATHON_DELIVERY_PLAN.md` and `13_HACKATHON_DEMO_AND_SUBMISSION.md` form the binding Track H delivery contract.

**Selected showcase:** **Connect → Verify → Reuse → Watch → Approve → Verify outcome**. An owner/developer connects two already-agentic websites. W3GENT's *own browser-executed agents* run network/connection diagnostics and expose an explicit, authorized capability. A reusable hosted link/embed provides an actual read/action UI. A persistent watch monitors a published public condition; when it changes, the user is notified, reviews the current provider-side data and explicitly completes an approved provider-origin operation. The provider produces a real persistent receipt. Keep the implementation narrow and dependable.

**What Track H is NOT:** a static prototype, chatbot-only page, hardcoded screenshots, three disconnected microdemos, independent product, new automated agentification SaaS, or a claim that all full-SaaS FRs are complete.

**Minimum release gates:** H-01–H-21 (scope), HA-01–HA-18 (acceptance), official conformance tests and submission artifacts. A smaller truthful demo that passes these gates beats a broader demo with fake successful actions.

## 3. Track P — Full Product / SaaS (large, long-term goal)

**Objective:** Continue from the same codebase until the full `W3GENT_MASTER_SPECIFICATION.md` and FR traceability are implemented and tested. The full product includes broad provider onboarding, comprehensive discovery and network editing, rich debugging/observability, complete reusable capability SDKs and embeddables, durable and resilient subscriptions, model/context/memory improvements, workspaces, security, operations, performance and ecosystem integrations.

**Schedule:** Quality- and adoption-driven, not limited by the hackathon deadline. Planning estimate from a solo developer workflow was about 12–18 months at 30–40 focused hours/week, with uncertainty; no delivery promise. Some Track P work can be developed before the deadline when it directly helps Track H. Additional features only when they do not jeopardize H gates.

**Completeness:** All three pillars remain equally significant **in the full product**. Track H intentionally implements a representative vertical slice of each pillar; postponing advanced implementation is NOT deleting the pillar from W3GENT.

## 4. Beyond Track P — Explicitly deferred future feature

Automatic client website agentification (ordinary URL/source → generated agent network + authorized site integrations + installation) remains **future roadmap**, governed by `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`. It is **not** a Track H feature and not a Track P v1 completion requirement. This is distinct from W3GENT's mandatory FIRST-PARTY conforming agent network, which must exist in Track H.

## 5. Separation of scope, not separation of software

| Concern | Track H: hackathon release | Track P: full product |
|---|---|---|
| Product / branding | W3GENT | W3GENT (same) |
| Repository / shared contracts | One W3GENT repo, reproducible | Extend the same repo, migrate APIs safely |
| First-party agentic website | **Required, demonstrated** | Retained and hardened |
| Discover/connect/build/debug | Exact URL import, visual network view, actual conformance diagnostics, narrow config/export | Broad discovery, visual authoring, deep tests, NANDA adapters, richer export |
| Publish/reuse approved actions | One secure approved capability + standalone share/embed and real outcome | SDK, multiple capability types, versioning, lifecycle and analytics |
| Watch/notify/act | One persisted public condition, durable check, in-app notification, explicit owner-origin action | Flexible condition logic, scalable workers, channels, enterprise reliability |
| Context/memory/cache | Safe bounded invocation and no-secret transfer; truthful provider accounting | Full scoped opt-in memory, context tooling and provider-specific optimizations |
| Integrations | Conforming runtime/real provider bridge; Otari or approved testable inference path | Additional NANDA, Neuro SAN Studio, models, MCP/WebMCP adapters |
| User/tenant management | Minimum secure demo or guest flow, no unauthenticated sensitive mutation | Full accounts, roles, tenancy, quotas and operations |
| Proof | Real public URLs, browser evidence, tests, 2-min demo and judge access | Full test matrix, versioning, SDK and production SLOs |

## 6. Engineering rules for the two tracks

1. **Track H gates first** in task choice, CI and release status until submission. Read the whole long-term spec before design, but do not try to implement all FRs before the hackathon.
2. Tag work items `H-P0`, `H-P1`, or `P`. `H-P0` = cannot submit a credible compliant artifact without it. `H-P1` = valuable enhancement only if P0 is reliable. `P` = after hackathon, unless reused safely by H.
3. **No placeholder success:** every claimed state change, monitoring match, external action, cache hit or receipt must be backed by real evidence. A deliberate scripted demo scenario with real persisted state is acceptable; inventing a result is not.
4. Unfinished features are absent from the live Track H navigation, or labeled honestly as planned. Never show functional-looking dead buttons.
5. Check compatibility with official MVP specification **at submission-period start** before and after coding. Newer runtime/spec features may be used only if the historical conformance baseline remains satisfied.
6. Maintain `TRACK_H_STATUS.md`, `IMPLEMENTATION_STATUS.md`, and FR traceability. Track H *Done* means test evidence, not code written. `H-...` IDs are hackathon delivery gates and do NOT replace master FR IDs.
7. Changes to the H release narrative or scope require a written ADR: why, replaced acceptance criterion, new demo story, risks and impact on the full product.
8. When in doubt, prioritize reliability, clarity, accessibility, genuine interoperable behavior and safe permissions over additional screens or model tricks.

## 7. Formal distinction: milestones

- **Hackathon submitted:** Track H gates pass and judges can access the public site through the judging period. This **does not** mean full W3GENT v1 is done.
- **Full product v1 complete:** Track P FRs and acceptance matrix verified, in addition to H foundations. This **does not** happen automatically upon submission or winning.
- **Future agentifier:** not scheduled; reopen only through explicit user/founder scope decision.

## 8. Why this strategy can compete

The submission must survive the first conformance pass/fail gate. Stage-two scoring values technical quality, design, impact and idea; our evidence is real third-party-origin interoperability, useful reuse, durable monitoring and transparent execution in one approachable workflow. **This is a competitive hypothesis, not a forecast or a promise of winning.**

## References

- Official rules: https://cognizant-agenticweb.devpost.com/rules
- Challenge overview: https://cognizant-agenticweb.devpost.com/
- Frozen specification candidate (historic repo commit, Profile 0.2): https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md
- Current evolving specification: https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md
