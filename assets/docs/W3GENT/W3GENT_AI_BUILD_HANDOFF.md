# W3GENT — AI Coding Tool Handoff (v1.4: ONE Product / TWO Tracks)

Use this companion prompt with **W3GENT_MASTER_SPECIFICATION.md**. The master document is authoritative; this file is a concise instruction for starting an implementation session.

## Project identity

**W3GENT — The Agentic Web Engine.** One open-source platform, not multiple brands or independent products. Three equally important functional pillars: (1) discover/connect/build/test/debug agentic websites, (2) safely publish/reuse/embed authorized website actions, (3) monitor public conditions and offer user-approved actions when they match.

**Scope:** Integrate already-agentic websites and publisher-authorized actions now. Automatic conversion of arbitrary ordinary client websites from URL/source and deployment to their domains is a **future feature**, not part of current implementation. Read `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`. W3GENT itself must still be a conforming agentic website now. All share one provider/capability model, permissions, tracing, UX and account/workspace layer.

## Paste into your AI coding tool — current recommended first message

> We are building **W3GENT**, one unified open-source agentic website and platform with **two development tracks**. **Track H is an independently complete Cognizant hackathon release; Track P is the entire long-term SaaS**, built afterward in the same repository. Do not create a separate hackathon product, and do not try to finish all master FRs before submission.
>
> Read the entire master spec for product context, then **prioritize** `10_ONE_GOAL_TWO_TRACKS.md`, `11_HACKATHON_RELEASE_SCOPE.md`, `12_HACKATHON_DELIVERY_PLAN.md`, `13_HACKATHON_DEMO_AND_SUBMISSION.md`, `07_FIRST_PARTY_AGENTIC_WEBSITE_REQUIREMENTS.md`, `04_SECURITY_INTEGRATION_RULES.md`, `05_AI_CODING_PROTOCOL.md` and `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`. Create `TRACK_H_STATUS.md` from the template. Use H-01–H-21 and HA-01–HA-18 to determine whether the hackathon release is done; unfinished advanced capabilities stay tracked for Track P.
>
> First verify and pin the applicable **submission-start Cognizant specification** (historic Profile 0.2 candidate and commit `fd872b9221aeb8ff762b75a5badbf84b23c133cc`) and working browser runtime; preserve a record of licenses and actual tests. **W3GENT must itself be a conforming public agentic website with browser-executed agents and actual registered site actions.** Build one tested end-to-end workflow: independent published providers → connection and diagnostic → reusable approved capability → durable public condition watch → real notification → user-approved provider-origin operation → persistent receipt. Use official runtime semantics, bounded contexts, origins, consent, and honest failure modes.
>
> Complete Track H gates G0–G7 before spending time on optional product features. Do not misrepresent fake transactions or simulated conditions as real. Produce public deployed URLs, a clear narrative, screenshots, open-source documentation, and a **public under-2-minute entrant-narrated YouTube demo** before **11 January 2027, 16:00 UTC**. Keep the public application accessible throughout judging. After submission, continue full Track P in the **same monorepo**.
>
> Before coding, inspect existing project state and report current H-P0 gate, dependency sequence, planned technical implementation and security checks. Execute first task; run actual tests; record exact evidence and blockers in status and requirement traceability files. Do not call a feature done because source files exist.

## Local workflow notes

- Windows development environment known to work with Git, VS Code, Node 24 and Python 3.11; use PowerShell or Git Bash as commands require.
- The Cognizant reference code was previously cloned separately under a `Hackathons/agentic-web` folder. **Do not mutate or overwrite it as W3GENT's app**; make a separate `Hackathons/w3gent` project and copy only documented and license-compliant runtime assets.
- Otari works with a browser-capable EU endpoint; the API key is private. Never paste or commit credentials.
- Reference tests already performed (pizza website actions, Otari inference, guesthouse/tour peer call) are learning evidence, **not** W3GENT integration tests.
- Production must use independent HTTPS origins, with provider-controlled authentication/approval and true receipts.

## Implementation start checklist

- [ ] Master spec and all linked official specs read
- [ ] Upstream commit and runtime SHA pinned, licenses verified
- [ ] Monorepo initialized and CI run
- [ ] Shared capability contract and security invariants established
- [ ] W3GENT public manifest, two-agent network, browser runtime created
- [ ] Otari/BYOK and grounded local site action verified
- [ ] All three pillars tracked in a single requirements traceability matrix
- [ ] Two independent persisted provider sites prepared
- [ ] First real cross-origin authorized connection tested

**Track H success:** independently working, public, conforming small W3GENT release meeting H-01–H-21/HA-01–HA-18, with real user journey and complete submission. **Track P success:** full master FRs and reliable production SaaS. Not three branded products.

## Addendum: Mandatory first-party conforming site gate

Before platform feature implementation, read `07_FIRST_PARTY_AGENTIC_WEBSITE_REQUIREMENTS.md`. W3GENT itself must serve its public manifest/portable network/links, run multiple real agents in the browser, expose validated site-owned operations and pass FP-01–FP-10. Do not claim W3GENT conforms because the official restaurant or guesthouse examples conform.


## AI runtime and memory contract (v1.2 addendum)

Read `08_AI_RUNTIME_MEMORY_CONTEXT_CACHING.md`. Implement mandatory bounded context, isolation and correct outcomes for H, and schedule the complete FR-081–FR-100 optimization/memory and extended test matrix as Track P unless security/conformance requires them sooner. Prompt caching is an optional provider capability (never fake metrics), while scoped bounded invocation context, memory privacy, actual tool outcomes and safe failure semantics are mandatory. Keep first-party browser execution and caller/peer BYOK isolation intact.
