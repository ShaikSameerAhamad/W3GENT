# W3GENT — Complete Engineering Handoff (Companion Guide)

> **v1.4 release strategy (20 November 2026): ONE goal, TWO tracks.** **Track H** delivers one narrow, fully functional, conforming public W3GENT release for the Cognizant hackathon; **Track P** delivers the complete SaaS later. Same product, repo, shared data and architecture. **Read `10_ONE_GOAL_TWO_TRACKS.md` and `11_HACKATHON_RELEASE_SCOPE.md` BEFORE choosing tasks.** The detailed master FR inventory describes Track P, not a requirement to build everything before submission.

**W3GENT — The Agentic Web Engine** is ONE unified, open-source product. This package supplements, and does not supersede, `W3GENT_MASTER_SPECIFICATION.md` (v1.0, 19 November 2026). All references to three functional areas denote first-class features of the same application, NOT independent products, brands, repos, apps or permission systems.

## Reading order for an AI coding assistant

1. `00_START_HERE.md` — overall decision ledger and document precedence.
2. `10_ONE_GOAL_TWO_TRACKS.md` — why we are shipping a smaller independent hackathon release first while preserving the full product.
3. `11_HACKATHON_RELEASE_SCOPE.md` — binding Track H H-01–H-21 functionality and out-of-scope boundary.
4. `12_HACKATHON_DELIVERY_PLAN.md` — concrete dependencies, calendar, gate checks, solo developer risks.
5. `13_HACKATHON_DEMO_AND_SUBMISSION.md` — HA-01–HA-18 judge tests, user story, demo video and submission checklist.
6. `W3GENT_MASTER_SPECIFICATION.md` — full product vision, architecture and authoritative long-term FR requirements; do NOT mistake full scope for Track H exit gate.
7. `07_FIRST_PARTY_AGENTIC_WEBSITE_REQUIREMENTS.md` — mandatory W3GENT self-agentification, publication and browser runtime behavior.
8. `04_SECURITY_INTEGRATION_RULES.md` — origin/key/consent/authorization boundaries that apply to BOTH tracks.
9. `01_EXECUTION_BACKLOG.md` — Track H gate order followed by full Track P development stages.
10. `02_END_TO_END_SCENARIOS.md` and `03_UX_AND_ACCESSIBILITY.md` — comprehensive journeys and UX; apply H release subset before full v1.
11. `05_AI_CODING_PROTOCOL.md` and `W3GENT_AI_BUILD_HANDOFF.md` — AI coding instructions and per-session evidence rules.
12. `06_RELEASE_ACCEPTANCE_MATRIX.md` — two-track verdicts, complete product matrix and adversarial tests.
13. `08_AI_RUNTIME_MEMORY_CONTEXT_CACHING.md` — privacy/conformance minimum for H, full AI runtime enhancements for P.
14. `14_AFTER_HACKATHON_PRODUCT_CONTINUATION.md` — roadmap for broadening the same shipped code after submission.
15. `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md` — explicitly deferred arbitrary-site automatic agentification, neither H nor P v1.
16. `TRACK_H_STATUS_TEMPLATE.md` and `REQUIREMENTS_TRACEABILITY_TEMPLATE.csv` — two separate progress/evidence trackers.
17. `schemas/*.json` and `examples/*.json` — W3GENT-proposed extension contracts; NOT official Cognizant schema.

## Product decision ledger (frozen unless founder changes it)

- Brand: **W3GENT** (working brand; final legal name/domain clearance pending). Descriptor: **The Agentic Web Engine**.
- Product: **one integrated platform**. One unified account/workspace/navigation, canonical provider and capability records, origin/security policy, trace and execution model. Never split feature areas into three branded subproducts.
- Three equal major functionality groups: (1) discovering, connecting, visually designing, validating, testing and debugging agentic websites; (2) publishing and reusing approved website capabilities through links, embeds and JS SDK; (3) monitoring published public conditions, notifications and provider-authorized follow-up actions.
- **Scope lock:** Automatically agentifying an ordinary client website from its URL/source, generating its agents, and installing them on that external website is FUTURE ONLY. Current publisher onboarding is for **already-agentic providers and manually registered/authorized capabilities**. See `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`.
- **Do not conflate:** W3GENT itself MUST be a working conforming agentic website now. This foundation is not postponed. See `07_FIRST_PARTY_AGENTIC_WEBSITE_REQUIREMENTS.md`.
- Include CRUSE dynamic UI, Mozilla Otari (including EU provider) + BYOK, NANDA Index integration via documented available interface, Neuro SAN Studio authoring interoperability, MCP and origin-controlled cross-site action extension.
- Core execution: conforming portable HOCON/JSON networks running in a normal browser. A backend is allowed for W3GENT application state and durable watches, but cannot be substituted for required browser execution.
- Provide a shared secure AI runtime with bounded context, session/task state, user-opt-in preference memory, provider-conditional prompt caching and truthful token/usage metrics. Detailed contract: `08_AI_RUNTIME_MEMORY_CONTEXT_CACHING.md`.
- Protect keys, credentials, private context, PII and provider control. No autonomous sensitive writes and no fake confirmed transactions.
- **One goal, two tracks:** Track H is the complete small hackathon release; Track P is the full product. Product completeness and quality, not the hackathon deadline, determine **long-term** scope. Track H can defer advanced FRs, but never required conformance, security, real outcomes or submission artifacts.

**Hackathon gate (verified rules):** First-stage pass/fail conformance; second stage equally weighted technology/design/impact/idea; public site, actual browser runtime and agent network, text, screenshots, entrant-narrated public YouTube video <2 minutes, free judging access. Deadline **11 Jan 2027 16:00 UTC**. Official rules: https://cognizant-agenticweb.devpost.com/rules . Historical spec candidate validated by repository fetch is **MVP Profile 0.2 / Nov 6**, revision `fd872b9221aeb8ff762b75a5badbf84b23c133cc`. Verify final history/application; Profile 0.3 is newer and cannot silently replace original baseline.

## Facts vs implementation proposals

**Verified learning:** on Windows the official examples were run, Otari inference worked, local pizza actions updated state, a CRUSE form appeared, and guesthouse/tour peer loading worked with consent. These were official sample tests; they do NOT prove W3GENT code is implemented.

**External facts that must be rechecked at implementation:** Cognizant repository changes frequently. As of the referenced 18 November 2026 MVP 0.3: exact name manifest resolution, browser local peer execution, declared site actions and third-party consent are required when applicable. Cross-site action bridging is an extension. The *website-enabled runtime in the agentify-website skill* includes action behavior absent from some upstream nsDeploy bundles. Verify and pin the exact commit/runtime; never assume an undocumented API exists.

**Our proposals:** Postgres/Redis/API routes, capability publishing convention (`w3gent-capabilities.json`), JSON schemas, component rendering details, rates and target reliability values are engineering defaults rather than externally mandated standards. ADRs can refine defaults while preserving product goals, traceability and safety invariants.

## Critical success test

A new developer should be able to run W3GENT, connect two independently hosted conforming agentic provider sites, test actual peer loading and remote approved capabilities, publish one reusable embed, set a durable watch on a public condition, observe a real source-state change, follow a notification, approve the provider's own write, and see a real persisted provider receipt — without changing W3GENT's code to add that provider and without surrendering the user's model key.

A polished UI without this working chain is not complete. An agent's textual statement of success is not a transaction receipt. A fake event fixture is useful for tests, not as a substitute for a persisted independent provider in the product demo.

## Track H vs Track P completion

- **Track H:** HA-01–HA-18 plus H-01–H-21 and official conformance; public demo can stand on its own. Many master FRs remain incomplete by design; do not mark them verified.
- **Track P:** the complete master specification, AI-runtime features and full security/release matrix, continuing from the same code.
- **Future:** client website agentification remains out of both releases.

## Source-of-truth precedence

1. Safety and required official MVP interoperability boundaries.
2. Explicit user/founder decisions documented above and in the master spec.
3. Pinned technical source and documented provider API behavior.
4. This two-track decision and Track H release documents (`10`–`13`) **for hackathon acceptance and sequencing only**, without deleting master FRs.
5. Master specification detailed requirements (FR IDs, invariant and API contracts) as the full Track P target.
6. Companion specifications, proposed schemas and ADRs.
6. Generated code comments and guesses (never authoritative).

If conflict arises, record an ADR, reason about it, implement the safe conforming behavior, and surface the conflict rather than silently inventing behavior. Do not ask the founder to re-answer already resolved product decisions.
