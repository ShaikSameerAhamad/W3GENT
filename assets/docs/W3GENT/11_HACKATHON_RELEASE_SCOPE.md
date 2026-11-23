# W3GENT — Track H Functional Scope & Build Contract

**Purpose:** The minimum complete product experience for a solo-founder hackathon submission. This document is **not** the full SaaS requirements list; it is the tested 2027 hackathon release contract. All three major pillars appear in one connected workflow. H identifiers are acceptance gates, not a replacement for the master's FR identifiers.

## Product demonstration story

A developer visits W3GENT (an agentic site itself), discovers and imports two independent already-agentic provider networks by URL, visually inspects their declared capabilities, uses W3GENT's own browser agents to test the connection, publishes/opens a reusable approved capability, configures a watch on a **real public provider condition**, observes a genuine update, and—after separate explicit permission—performs an owner-origin operation and sees its actual persisted receipt. The user can inspect the trace and understand exactly what was sent, where it ran, why it succeeded or failed, and what was **not** accessed.

### Required implementation: H-P0 (cannot be cut without replacing the user journey)

| ID | Required behavior | Concrete completion evidence | Master mapping |
|---|---|---|---|
| H-01 | Public W3GENT web UI reachable over HTTPS in modern browser, polished responsive shell, accessible core path | No login dead end; desktop/mobile smoke; screenshots | §9, UX |
| H-02 | W3GENT hosts a valid public `agent-manifest.json` + resolved data-only network `.network.json` + required discovery/link artifacts, using the officially pinned runtime conventions | Public 200 JSON, schema checks, correct network name and first-party origin | FR-060, FP |
| H-03 | W3GENT ships genuine browser JavaScript agent execution with a coordinator and ≥1 useful specialist agent; streamed output optional | Browser runtime executes a real internal delegation and validated tool | FR-060–063 |
| H-04 | Its *own* registered `website_*` actions use real W3GENT app functions; at least one read and one scoped write with user confirmation and state re-read | Visible before/after server or page state; verified action test, denial test | FP, §8 |
| H-05 | Working LLM inference path for public judges without requiring their paid key; BYOK optional with safe browser-side handling | Judge test via clean browser, rate-limited demo credentials never delivered to browser | §8, Security |
| H-06 | Two independently hosted conforming provider websites on separate origins, with distinct persistent state and safely shared reads; at least one explicitly approved write via provider-own origin | Public source repos/URLs, provider read changes as source data changes, DB read-back and receipt | §12, E01 |
| H-07 | Exact URL import and consent-first partner loading; network/manifest checks and provenance display | Valid site A/B imports; malformed, denied, 404, CORS failure states | FR-001–003, B01 |
| H-08 | Focused network visualization: agents, relationships, cross-origin peer and approved capabilities; interactive detail pane | Graph reflects imported real definitions; no fictional edge | FR-010–014 |
| H-09 | Real browser connection test and transparent diagnostics/trace for peer call and tool result | Step log with origin, consent, real network load, elapsed result, error redaction | FR-020–028 |
| H-10 | Publish/reuse **one** authorized provider capability (read plus action transition where supported) with a shareable hosted link **and a working isolated embed** usable on an independent page | Third page opens component and gets actual provider public data; embed never exposes key | FR-030–039 |
| H-11 | A provider-approved *public* condition (e.g., workshop seats > 0) can be watched; source URL, typed field and cadence declared | Creates persisted watch, real source read, value+timestamp | FR-050–054 |
| H-12 | Durable background watch checking and deduplicated match notification, even after user closes app/tab | Close tab, change provider state, worker persists, exactly one in-app notification | FR-053–056 |
| H-13 | Notification click opens current source evidence, a fresh recheck and explicit approval to perform a provider-origin operation, returning actual receipt | Cancel has no side effect; approve creates persisted provider record; no auto-retry on ambiguous write | FR-057–058, Security |
| H-14 | One coherent cross-pillar navigation and consistent provider/capability identities, not three separate apps | Import once then view same object from network, component and watch | E02, §9 |
| H-15 | Mandatory security: origin allowlists, peer consent, no secret transfer, input schemas, write approvals, private-context isolation, bounded agent execution | Automated negative cases and actual browser captures | §11, FP, AI |
| H-16 | Source-available, reproducible public repository with correct third-party license notices, setup and runnable tests | CI clean checkout passes; documented attribution; source public | §13, E04 |
| H-17 | Official baseline conformance: pin original submission-start spec and prove every applicable required check, including failing negative cases | `docs/upstream-compatibility.md` commit+version, conformance test log, browser video | A02, §13 |
| H-18 | Live public demo remains freely testable throughout judging, no privileged user account/paid BYOK required | Judge walkthrough verified on clean browser; safe rate-limited default path | Submission rules |
| H-19 | Honest UI for unsupported features, denied consent, stale conditions and unknown write outcomes | No fake successful confirmation, no clickable unfinished controls | UI, §11 |
| H-20 | Submission description, public YouTube demo <2 minutes with entrant narration, website URL, screenshots and open-source/community links | Artifacts exist, are public and consistent with actual release | Rules |
| H-21 | Stable deploy and smoke test against final published URLs across independent origins; release notes and rollback | Repeated browser tests, public HTTP checks and deployment verification | §13 |

**Important:** H-06 independently hosted provider sites are test environments to *prove* W3GENT interoperates; they are not W3GENT subproducts. They must persist actual state. A state reset via a visible provider admin control can be used to stage a reproducible demonstration, never to falsify a receipt.

### Explicitly optional H-P1 improvements (build only after H-P0 gates pass)

- More expressive graph editing and export; save/restore workspaces; real NANDA search if API is ready.
- Additional embed variants and action catalog examples; richer permission diff.
- CRUSE-enhanced dynamic forms/choices and cost-aware traces beyond minimum usable UI (but any CRUSE explicitly required by the pinned profile must still be supported).
- Optional BYOK selector, multiple inference providers, deep model metrics, expanded history and cache visualization.
- Second notification channel (email), richer watch condition expressions, rate-limit dashboards.
- Improved mobile graph editing, developer docs and sample integrations.

### Track P (full SaaS) — deliberately NOT hackathon blockers

Full visual network authoring/export studio, comprehensive NANDA discovery, Neuro SAN Studio round trips, many MCP/WebMCP adapters, customizable multi-tenant dashboards, universal provider SDKs, full embed lifecycle/version governance, advanced subscription expressions and event streaming, enterprise security and resilience, deep agent evaluations, long-term opt-in memory, prompt-cache optimization across providers, scalable jobs/billing/quotas, comprehensive API/public docs. See master FR list and `14_AFTER_HACKATHON_PRODUCT_CONTINUATION.md`.

### Out of scope even for Track P v1

Automatic ordinary-client-website URL/source agentification, CMS install, privilege inference from HTML, and one-click deployment to third-party sites are deferred future agentifier features; see `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`.

## User-facing screens for Track H

1. `/` landing: one-sentence value, interactive demo invitation, links to docs/source, clear current functionality.
2. `/app` or `/demo`: guided **Connect → Verify → Reuse → Watch** path; unauthenticated guest or explicitly provided shared demo persona, without private data exposure.
3. `/app/networks/:id`: network graph, owner origin, manifest details, consent and run diagnostic.
4. `/app/capabilities/:id`: genuine preview, shareable URL/embed, published schema, trust/permissions.
5. `/app/watches`: create one supported watch type, status, source timestamp, matching events, notification, action path.
6. `/app/activity/:runId`: redacted execution receipts and failure states.
7. `/docs` and `/about`: what W3GENT does, how another agentic site integrates, real limitations and security model.

These may be implemented as integrated routes or panels. No need for elaborate account administration in the hackathon release unless required to prevent users tampering with others' watches.

## Hard operational choices and guardrails

- Prefer one **authorized public condition field** `available_seats` plus comparison `> 0`. Make its source observable in a real provider admin UI; do not invent a generic crawler for this release.
- For writes, let the provider's own origin execute and confirm (popup/bridge/MCP policy as actual runtime permits). Do not place buyer names, card details or credentials in agent prompts or peer request texts.
- A shareable hosted URL is the fallback route; a working isolated **embed** is part of the intended H story and must be genuinely tested. If embedding is technically blocked, document a scope-change ADR and adapt the demo/claims truthfully rather than pretending a link is an embed.
- Hosted durable watch jobs are a W3GENT backend extension, not the spec-defined browser agent execution; they must not be passed off as running an agent on a closed tab.
- Always distinguish validation statuses: `declared` (manifest says so), `tested` (our test succeeded) and `verified` (credentialed/site-owner proof, only if implemented).
- Public demo inference must have an explicit quota and abuse protection; avoid hiding private model keys in browser JS, public JSON or logs. BYOK optional if security is verified.

## Release-cut decisions (reliability overrides showmanship)

Any requested H feature not in H-01–H-21 is **non-blocking** unless needed for rule conformance. Do not cut mandatory spec conformance, original contribution, real provider data, consent, security, functional cross-pillar story or required submission artifacts. If something critical is blocked, write ADR and redesign the narrow path safely; do not secretly substitute scripted LLM outputs or unsupported cross-origin calls. 
