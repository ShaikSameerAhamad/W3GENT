# W3GENT — Master Product & Engineering Specification

**The Agentic Web Engine**  
**Document type:** Product requirements + architecture + technical contracts + implementation guide + acceptance criteria  
**Status:** Authoritative implementation blueprint / design proposal; features are **not** assumed implemented  
**Version:** 1.0 base specification (19 November 2026); **release strategy addendum: engineering pack v1.4 (20 November 2026)**  
**Reference:** Historical submission-start candidate: Cognizant MVP Profile **0.2 (6 November 2026)**, GitHub revision `fd872b9221aeb8ff762b75a5badbf84b23c133cc`; newer Profile 0.3 (18 November 2026) is a separate evolving reference. Confirm official applicable baseline/history before final release.  
**Primary audience:** Human founders/designers, AI coding agents, developers, testers, contributors

> **Project mission:** Make the open agentic web usable. W3GENT is **one open-source platform** that lets people discover and connect agentic websites; design and debug interoperable multi-agent experiences; safely expose and reuse website capabilities through links and embeds; and subscribe to meaningful website conditions so that an authorized action is ready when those conditions become true.
>
> **Non-negotiable:** W3GENT is **one product with one brand, one account/workspace, one permission system, one capability registry, one execution foundation, and one coherent design system**. Never split it into independently branded subproducts. The previously discussed names for connection testing, reusable actions, and monitoring are retired and must not appear as names of product sections, packages, or user-facing apps.

---

## 0. Read this before writing code

### 0.1 Authority, decisions and uncertainty

This document expresses the product the user has requested, not a claim that these features already exist. **Product decisions** below are confirmed by the user. **Engineering choices** are recommended defaults for a new implementation and may be changed if a better, documented technical reason exists. **External capabilities** (NANDA, Neuro SAN, nsDeploy/bridge, CRUSE, Otari, MCP/WebMCP) must be checked against the installed/checked-out version before using undocumented APIs. Where the spec refers to a proposed W3GENT extension, it is **our convention**, not a requirement of Cognizant's MVP.

The **complete product scope is not restricted by the hackathon deadline**. We have **ONE product and TWO tracks**: **Track H = a bounded, independently valuable, spec-conforming hackathon release by January 11, 2027**, demonstrating a real narrow slice of *each* major area; **Track P = the complete long-term SaaS** implementing this master FR inventory. Track H is a release milestone of the same codebase, **not** a separate project and **not** a claim that all master FRs are complete. The exact requirements and gate order are in `10_ONE_GOAL_TWO_TRACKS.md` through `14_AFTER_HACKATHON_PRODUCT_CONTINUATION.md`. Do not sacrifice safety/conformance/real outcomes, or replace unfinished features with fake buttons, decorative graphs, fabricated receipts or simulated external transactions presented as real.

### 0.2 Confirmed product decisions

| Decision | Status / implementation meaning |
|---|---|
| Name | **W3GENT**, working brand pending domain/trademark clearance. Pronunciation: “W-three-gent”. |
| Descriptor | **The Agentic Web Engine**. |
| Organization | **One unified platform**, not three separate apps/products. |
| Source model | **Open source** (select a compatible license after dependency/license audit; recommended Apache-2.0 if compatible). |
| Primary technology | Existing web: HTML/CSS/JS, HTTP(S), JSON/HOCON, browser security, CORS, MCP, portable agents. |
| Runtime | Browser-executed portable multi-agent networks conforming to Cognizant's minimum profile. |
| LLM | Mozilla **Otari** first; optional **BYOK** / supported provider selection. EU Otari host supported. |
| UI | Premium, clean, accessible, responsive; strong developer UX and polished end-user UX. |
| Dynamic interface | **CRUSE** is included as a first-class capability, not a decorative chatbot addition. |
| Agent discovery | Integrate **NANDA Index** where its real, documented interface permits; also support direct URLs and publisher catalogs. |
| Authoring | Integrate **Neuro SAN Studio** as an authoring/import/export option; do not depend on a hosted service for core operation. |
| Cross-site operations | Include the **authorized cross-site actions extension** with origin isolation, explicit consent, provider-controlled execution, and receipts. |
| Security | BYOK never goes to peer sites or W3GENT's monitoring worker. Sensitive action approval belongs to the runtime/provider, not an LLM. |
| Development | Working local environment already tested on Windows, Node 24.7.0, Git, Python, VS Code. |
| Existing tests | Agentified pizza actions, Otari inference, CRUSE interactive forms, and guesthouse-to-harbor-tour peer communication have been demonstrated using official examples. **They do not prove W3GENT is built.** |
| Audience | Developers and website owners **plus** people who benefit from reusable and subscribable capabilities. |
| Scope priority | The three core pillars are **equal major capabilities in Track P**; Track H proves one *real representative vertical slice* of each, without lowering their long-term importance. |
| Release strategy | **One W3GENT product, two tracks:** a narrow complete hackathon release (Track H), then the full SaaS (Track P) in the same repository/architecture. `10_ONE_GOAL_TWO_TRACKS.md` sets release precedence. |
| Hackathon acceptance | W3GENT itself must conform, be publicly available, and demonstrate the cross-pillar user journey with real independent providers, owner-origin approval and receipts. See `11`–`13` companion docs. |
| Current vs future agentification | **Current:** W3GENT itself MUST be conforming and support existing agentic providers and expressly registered capabilities. **Future only:** Automatically convert an ordinary client website from URL/source, generate/integrate agent actions and install/deploy on that client site. Do not treat this as a current FR, user journey or release gate. See `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`. |

### 0.3 Decisions deliberately left configurable

* Production domain, final logo/palette, legal entity, and validated trademark status.
* Specific paid hosting provider and budgets; architecture must work without AWS-specific lock-in.
* Supported production identity provider(s); email/passwordless can be first.
* Which real external websites have explicitly opted into actions. Do **not** assume arbitrary third-party websites can be booked or controlled.
* Final license subject to dependency and fork-license verification.
* Exact NANDA APIs, authenticated MCP flow, WebMCP support, and version-specific CRUSE schema: verify documentation before implementing an adapter.

### 0.4 Binding standards and technical sources

Read these in their entirety at implementation start and record commit SHAs:

1. [Cognizant challenge repository](https://github.com/cognizant-ai-labs/agentic-web)
2. [Submission-start historical specification candidate — Profile 0.2 / 6 Nov 2026](https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md). The official hackathon rules bind the version as of the start of the submission period, NOT an arbitrary newer `main`; confirm repo history and record applicability. Also inspect the [current evolving specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md), newer Profile 0.3 as of the 18 Nov snapshot, for compatible improvements.
3. [Agentify-website skill](https://github.com/cognizant-ai-labs/agentic-web/blob/main/skills/agentify-website/SKILL.md)
4. [Agent linking and bridge reference](https://github.com/cognizant-ai-labs/agentic-web/blob/main/skills/agentify-website/references/linking.md)
5. [Neuro SAN HOCON reference](https://github.com/cognizant-ai-lab/neuro-san/blob/main/docs/agent_hocon_reference.md)
6. [nsDeploy](https://github.com/cognizant-ai-lab/nsdeploy) (reference runtime; **do not silently replace the skill's website-enabled browser runtime with upstream nsDeploy runtime**)
7. [Neuro SAN Studio](https://github.com/cognizant-ai-lab/neuro-san-studio)
8. [NANDA Index](https://nandaindex.org/)
9. [Mozilla Otari](https://otari.ai/)
10. [MCP specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) and [WebMCP draft](https://webmachinelearning.github.io/webmcp/) (WebMCP is optional/experimental)

**Version rule:** The source repository changes rapidly. Pin the exact runtime distribution in our repository, include attribution and license, maintain a `UPSTREAM_COMPATIBILITY.md` record, run upstream conformance tests after deliberate updates. Do not rely on an unversioned CDN script for critical runtime behavior.

---

### 0.5 Release policy: one product, two tracks

Before coding, read `10_ONE_GOAL_TWO_TRACKS.md`, `11_HACKATHON_RELEASE_SCOPE.md`, `12_HACKATHON_DELIVERY_PLAN.md`, `13_HACKATHON_DEMO_AND_SUBMISSION.md` and `14_AFTER_HACKATHON_PRODUCT_CONTINUATION.md`. **Track H** is a conforming, judge-testable, genuinely useful W3GENT release with an end-to-end cross-site action path. **Track P** is the full FR scope in this document. Automatic client-site URL-to-agentification remains a *later future* feature and is not in either release. The official rules, privacy/safety invariants, and confirmed founder choices override all plans. When Track H differs in timing/feature coverage from long-term phase tables, use Track H for release gating without deleting Track P requirements.

---

## 1. Vision, problem and positioning

### 1.1 Core problem

The conventional web exposes pages, but users and agents need **capabilities**: things a site can answer or do. An emerging ecosystem publishes agent networks, yet it is still difficult to (a) find and connect compatible networks, (b) inspect how a connection works and why it fails, (c) reuse an approved remote website action in another experience, and (d) subscribe to a future condition then carry through an action. These are parts of the **same user journey** and should share one engine.

### 1.2 Product definition

W3GENT is a unified, browser-native platform with three first-class capability areas:

1. **Discover, connect, build and verify:** Import agentic websites, inspect published networks, visualize agent/tool/peer graphs, configure allowed links, test true browser interoperability, debug failures, and export conforming integrations.
2. **Publish, share and reuse capabilities:** Turn *explicitly provided, authorized and schema-defined* actions from participating sites into secure action URLs, embeddable components and SDK integrations. Recheck capabilities and respect their owning origins.
3. **Watch, subscribe and act:** Let users define conditions on provider-exposed facts, store subscriptions, monitor with a separate hosted service, deliver alerts, revalidate results, and invoke the approved provider action when the user returns.

These areas **work independently and compose seamlessly**. A developer may only need connection diagnostics; a website owner may only embed a capability; an end user may only watch conditions. They all share the same capability records, policies, execution traces and identity.

**Present scope boundary:** Website owners in this version join through existing conforming agentic websites, approved network definitions and authorized capability registration. W3GENT does not automatically transform an arbitrary ordinary website submitted by URL into an agentic site. That client-agentification pipeline is explicitly deferred (see `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`). This in no way defers the mandatory first-party W3GENT agent network and browser runtime.


### 1.3 Positioning and differentiation

**Tagline (draft):** “Connect the web. Put it to work.”  
**Short pitch:** “W3GENT makes agentic websites discoverable, interoperable, reusable and actionable—even when you're waiting for the right moment.”

Not another generic chatbot, directory, website scraper, AI-agent SDK, workflow automation clone or static agent visualizer. The distinction is a **single lifecycle for a published web capability**: discover → validate → connect → expose → reuse → watch → approve → execute → verify.

### 1.4 Who uses it

| Persona | Job to be done | Main surface |
|---|---|---|
| Independent developer | Connect compatible websites without hand-editing numerous manifests; reproduce bugs; export an integration | Developer workspace |
| Website owner / publisher | Publish safe, reusable and watchable capabilities; manage who may call them | Publisher console |
| Application developer | Embed an authorized third-party function in an app with minimum integration code | Embed builder + SDK |
| Individual end user | Follow a condition across providers and complete the useful action when possible | Watches / activity / action review |
| Open-source contributor | Validate protocol compliance; contribute adapters and widgets | Documentation, tests, packages |

### 1.5 Product principles

1. Capability-first, not chat-first. Chat is one interface; graph, form, embed and alert are equally valid.
2. Permission before cross-origin contact, not just before writes.
3. Ground truth from the owning system; never substitute an LLM's statement for a receipt or live availability.
4. The provider owns authentication, authorization, business rules and final writes.
5. Human approval for consequential operations. Never silently purchase, book, send, cancel or mutate remote accounts.
6. Open standards at the edges, W3GENT-specific extensions only where strictly needed and explicitly documented.
7. Reusable components are generated **from schemas and policies**, not arbitrary scraped buttons.
8. Durable monitoring is hosted; browser agent execution is tab-scoped. Do not conflate the two.
9. One accessible design system and coherent product navigation.
10. Honest failure modes, auditable history and clear cost/consent visibility.

---

## 2. Product navigation and user experience

### 2.1 Top-level information architecture

Use a **single web application**, one sign-in and consistent sidebar/top bar:

- **Overview** — connected providers, active watches, reusable capabilities, recent runs, issues and calls to action.
- **Discover** — search/import agents by URL, browse verified capabilities, optional NANDA search.
- **Workspace** — visual network graph, connections, permission editor, test/playground, traces and export.
- **Capabilities** — catalog, action detail, share link and embed builder, usage and policy status.
- **Watches** — create/edit/disable subscriptions, alerts, condition status, history, and action review.
- **Activity** — unified trace timeline and action receipts, with filtering across all areas.
- **Settings** — LLM/BYOK, identities, notifications, access, allowed origins, audit, developer tokens, privacy.
- **Docs** — SDK, provider onboarding, manifest examples, protocol compatibility, recipes.

**Do not create three app brands or three disconnected dashboards.** Use functional labels above. Each surface uses shared `Provider`, `Network`, `Capability`, `Policy`, `Trace`, `Receipt`, `Watch` and `User` records.

### 2.2 Design directions

* Premium, modern design suitable for an infrastructure company, not neon “AI” decorations.
* Neutral light and dark modes; restrained one-accent palette; generous whitespace and precise typography. Do not invent a permanent brand palette until design review.
* Responsive at 375px+ mobile; graph editor usable on desktop with a mobile read-only/limited editing fallback.
* Accessibility: WCAG 2.2 AA target, keyboard support, visible focus, proper labels, contrast, screen-reader descriptions, reduced-motion support, meaningful validation messages.
* Clear state distinctions: `not tested`, `working`, `needs approval`, `denied`, `failed`, `unavailable`, `unknown outcome`, `confirmed`.
* No decorative controls that perform no action. Never show “connected” until a real check passes.

### 2.3 Primary journeys

**Developer — build a connection**
1. Enter a known peer-network URL, e.g., `https://provider.example/agents/network_name`.
2. Runtime asks permission before contacting the third-party origin.
3. Fetch and validate exact manifest/network, show capabilities and boundaries.
4. Add to workspace graph and select permitted relationship to another provider.
5. Run a real approved browser interoperability test (not just backend fetch).
6. Inspect trace (manifest fetch, CORS, model, agent delegation, tool, consent, error).
7. Export a versioned interoperable website bundle / `links.json` / configuration + README, run generated tests.

**Publisher — make a capability reusable**
1. Import or create a compliant agentic website/network and register actual site actions.
2. Explicitly publish an approved read/action contract with schemas and allowed caller origins.
3. Add authorization policy, confirmation mode and receipt mapping.
4. Test read flow, write flow and rejected/timeout states using hosted preview.
5. Generate a secure action link or embed snippet, with version pin and origin restrictions.
6. Review activity and revoke/rotate a capability later.

**End user — act now**
1. Discover a capability or open a trusted action link/embed.
2. See provider, action purpose, known cost/data requirements, and the destination origin.
3. Review permission request; provide necessary data through validated UI/CRUSE.
4. For a remote write, continue in the owning provider's controlled page/window, confirm there.
5. See real receipt or `unknown` status; never receive fake success.

**End user — act later**
1. Open a public watchable capability, define condition(s), frequency/notification channel.
2. Preview which public provider data is monitored and which remote write would eventually be offered.
3. Enable a durable watch. Monitoring worker checks only approved public state; no BYOK or user credential involved.
4. On match, receive an actionable alert with source, timestamp and evidence.
5. Open app; live revalidation runs; review action; authorize provider-side operation.
6. Receive receipt; watch may remain active, pause or complete based on explicit user preference.

---

## 3. Complete functional requirements

Identifiers `FR-*` below are acceptance-trackable. A feature is **done** only when its success, denied, invalid and recovery paths are implemented and tested.

### 3.1 Unified provider, network and capability discovery

**FR-001 — Direct import.** Accept a full, exact published peer-network URL. Resolve the site base, fetch `agent-manifest.json`, require an exact network-name match, fetch the declared resolved `.network.json`/HOCON artifact, validate and display it. No guessing another network on mismatch.

**FR-002 — Origin consent.** Prompt before third-party contact, including manifest fetch and MCP discovery, as required by profile. Remembered consent limited to a chosen session/destination scope.

**FR-003 — Network inspection.** Show metadata, front agent, internal agents, input/output schemas, tool/MCP references, linked sites, declared capabilities, model hints, policy and source URLs. Clearly mark unverified claims.

**FR-004 — Discovery sources.** Direct URL (always); publisher contributed catalog; NANDA via real documented API/SDK; optionally HTML discovery hints when supported and consented. NANDA must be an adapter, not a hard dependency.

**FR-005 — Search.** Search networks by stated capability, provider name, categories and verified features. Ranking must distinguish declared capability from tested availability. No invented ratings or reputation.

**FR-006 — Verify identity.** Record provider origin and any verifiable publisher identity; label unverified vs verified. A discovered name alone is not proof of ownership.

**FR-007 — Refresh/version drift.** Save artifact hashes and fetch timestamps. Warn when published network or capability contract changes; require re-review if permissions or write semantics changed.

**FR-008 — Import failures.** Explain DNS, HTTPS, CORS, 404, invalid JSON, exact-name mismatch, schema rejection, denied origin, redirect, untrusted code and timeout. Do not silently bypass CORS with proxying.

### 3.2 Visual agent network builder and connections

**FR-010 — Graph canvas.** Render internal agents, remote networks, action nodes, MCP servers, notification/watch nodes and execution paths; distinct visual node types and edges.

**FR-011 — Manage connections.** Users add/remove/reorder allowed links and configure policies through a form and graph, with schema validation. Unconnected or unsupported capabilities must be visible.

**FR-012 — Reusable templates.** Provide well-tested standard network shapes (front agent + specialists, delegated partner, monitored read → action) as editable presets, never simulated runtime magic.

**FR-013 — Code-aware editing.** Side-by-side graph and underlying HOCON/JSON; changes validated both directions. When exact graph-to-HOCON semantics cannot be preserved, present a warning rather than silently erasing config.

**FR-014 — Studio interoperability.** Documented import/export compatibility with Neuro SAN Studio and canonical Neuro SAN HOCON; link/open Studio if embeddable APIs are unavailable. Do not invent a Studio API.

**FR-015 — Config generation.** Export resolved network definition, `agent-manifest.json`, `links.json`, website runtime and integration instructions with correct URLs and peer policies. Use approved pinned runtime files and legal attribution.

**FR-016 — Change review.** Diff old/new network definitions and permissions; detect new peer origins/tools/actions, changed instructions, modified schemas and risk-level changes.

### 3.3 Browser interoperability testing, troubleshooting and observability

**FR-020 — Real browser test.** Perform tests inside actual browser origin/security conditions with the selected runner/model and approved peer. A server-side HTTP probe is supplemental only.

**FR-021 — Protocol validation.** Validate exact-network selection, manifest fields, resolved network schema, tool names, front agent, duplicates, missing references, links, limits and supported execution definitions.

**FR-022 — Environment tests.** Test cross-origin CORS for public artifacts, bridge availability, consent refusal, allowed/denied peers, direct router reachability, MCP reachability and model capability errors.

**FR-023 — Live execution trace.** Time-ordered events: network loaded, model configured (no keys), agent invoked, tool offered/called, arguments redacted when sensitive, prompt-free capability metadata, consent requested/denied/granted, read completed, write proposed/confirmed, receipt, unknown outcome, timeout.

**FR-024 — Action troubleshooting.** Distinguish `tool call sent`, `HTTP 200 received`, `business action confirmed`, and `business outcome unknown`.

**FR-025 — Reproducible tests.** Save deterministic scripted-model test cases and public fixture snapshots. For tests with real credentials, store only references to local secrets; exports must never contain API keys or private payloads.

**FR-026 — Export diagnostics.** Produce shareable redacted JSON and human-readable bug report with runtime version, artifact hashes, event timeline and actionable cause hypotheses.

**FR-027 — Conformance suite.** Support seven official MVP checks (see §13) plus W3GENT-specific integration checks, with pass/fail/not-applicable and reproducible evidence.

**FR-028 — No fabricated fixes.** Offer suggested configuration changes and validated exports, but never claim a remote CORS policy was fixed unless the remote publisher changed and test passed.

### 3.4 Reusable website actions, links, embeds and SDK

**FR-030 — Capability inventory.** Extract action metadata from explicitly registered site actions, compatible MCP descriptors, or publisher-supplied W3GENT extension. A generic peer network without action bridge can still answer, but may have **no executable external actions**.

**FR-031 — Provider opt-in.** Publisher selects individual actions permitted for sharing, exact allowed origins, required fields, effect level, consent mode, token/identity policy and version.

**FR-032 — Read vs write.** Read actions may be exposed over a provider-owned, origin-checked bridge or documented MCP endpoint. Remote writes must execute under provider control, with explicit user confirmation and appropriate user authentication.

**FR-033 — Shareable action link.** Stable link to a specific action/version hosted by W3GENT; shows verified provider identity, description, schema, conditions, permissions and launch flow. Links never contain API keys, payment data or sensitive personal values.

**FR-034 — Embeddable component.** Generate iframe or JS bootstrap (preferred isolated iframe) displaying the provider's published action UI. Use origin-bound `postMessage`, exact target origins, nonce/session binding, allowlisted messages and no parent-page secret access. Embeds degrade to a secure link if third-party embedding is refused.

**FR-035 — Typed SDK.** Publish `@w3gent/embed` and `@w3gent/provider` packages for TypeScript/JavaScript with typed schemas, predictable errors, opt-in events, strict validation, tests and examples.

**FR-036 — Generated UI.** Build a deterministic form from JSON Schema/CRUSE, show action details and editable inputs, clearly mark confidential fields to be entered only on provider origin where needed.

**FR-037 — Provider-controlled execution.** Provider auth and write happens in provider's own browser context/popup or supported authenticated MCP service. No unauthorized cross-origin API requests from W3GENT.

**FR-038 — Receipts.** Store receipt metadata and verified provider action identifier; a confirmation only counts if the provider reports it. Never treat LLM text as proof.

**FR-039 — Revocation.** Publisher can unpublish a capability, change allowed origins, rotate action version, pause external writes and invalidate old share links. Embeds must show `revoked` instead of attempting execution.

**FR-040 — Versioning.** Semantic version or content hash; record compatibility and pinned version. Breaking schema/policy changes require re-review.

### 3.5 Watchable conditions, subscriptions and actionable notifications

**FR-050 — Monitorable capability.** Watches apply to explicitly published, read-only, public facts with a stable schema, source timestamp and rate policy, or an approved signed webhook feed. No scraping arbitrary logged-in sites.

**FR-051 — Condition builder.** Define comparisons (`equals`, `not_equals`, `gt`, `gte`, `lt`, `lte`, `contains`, `changes_to`, `available`) over allowlisted typed fields, with AND/OR grouping. Provide preview from live sample data and semantic labels.

**FR-052 — Subscription lifecycle.** Create, pause, resume, disable, delete; choose repeated alerts vs first-match completion; choose alert cooldown/deduplication and timezone.

**FR-053 — Durable monitoring.** Scheduled worker polls only registered/approved provider data feeds under published rate limits. Persist last observation, next check, result hash, source evidence and errors. A normal browser tab does not supply durable execution.

**FR-054 — No secret inheritance.** Worker never sees browser BYOK API keys or private peer `sly_data`. If a watch would require personal login to evaluate, label it unsupported until a dedicated user-authorized hosted provider integration exists.

**FR-055 — Match evidence.** Notification must show which provider, observed field/value, verification time, expiry/freshness and action proposed. A match is not a reservation or guaranteed future availability.

**FR-056 — Notifications.** In-app notifications always; email optionally with explicit opt-in; web push if browser/hosting supports it, with fallback. Respect user quiet hours and rate limits.

**FR-057 — Revalidation.** Before proposing a write, re-read the live state and check that the opportunity still exists. If stale, show state change and suggest continuing the watch.

**FR-058 — Approval and result.** User reviews provider, arguments and consequences, then opens authorized provider flow. Store receipt or `unknown` outcome; never automatically retry a potentially completed write.

**FR-059 — Safety controls.** Per-user quotas, polling budgets, provider rate limits, anti-spam, malicious-provider blocklist, alert deduplication, retention policy and cancellation.

### 3.6 Browser agent orchestration and CRUSE

> **RELEASE-BLOCKING FOUNDATION:** W3GENT **itself** must be a conforming, publicly accessible Open Agentic Web website. Its published browser-run multi-agent network must invoke real W3GENT site-owned actions on the same application state as the visual UI. A developer dashboard that only lists, connects or generates agents does not satisfy the requirement. See `07_FIRST_PARTY_AGENTIC_WEBSITE_REQUIREMENTS.md` for concrete agents, actions, user journeys, judge access and FP-01–FP-10 acceptance tests. Implement this foundation **before** treating other functionality as complete.

**FR-060 — First-class W3GENT agent network.** Publish at least two meaningful agents, e.g. `front_coordinator`, `network_specialist`, `capability_specialist`, `watch_specialist`, with strict invocable schemas and explicit tool sets; do not add agents solely to inflate count.

**FR-061 — Grounded actions.** W3GENT's agents use actual workspace/capability/watch state through validated local actions. They must refuse unsupported operations.

**FR-062 — Browser-native inference.** Pin compatible browser runtime; Otari initial default provider profile (EU and standard base URLs), other supported OpenAI-compatible providers, BYOK settings; block requests cleanly when key missing and provider demands one.

**FR-063 — Delegation.** Internal agent-to-agent delegation and external peer loading with the caller's model/limits. Peer cannot replace caller router, steal key or gain caller-site tools.

**FR-064 — CRUSE surfaces.** Agent-generated forms/choices/cards/tables/action proposals; validate schema and sanitize rendering; never execute actions directly from model-produced markup.

**FR-065 — Deterministic interface fallback.** If CRUSE fails or model unavailable, all core screens and actions remain available through ordinary React forms and controls.

**FR-066 — Cost and execution limits.** Show selected provider/model, approximate tokens and errors without secrets; enforce bounded remote calls, depth, steps, time and concurrency.

**FR-067 — User actions.** Chat suggestions can prefill state or generate a proposed configuration, but critical changes require explicit user review; runtime/provider owns final execution authority.

### 3.7 Security, policy, accounts, operations

**FR-070 — Identity.** Account for saved workspaces, saved watches and publisher management; anonymous guests may inspect public capabilities with limited quotas. Publisher ownership must be verified before sensitive configuration.

**FR-071 — Workspace permissions.** Owner/admin/editor/viewer roles for workspaces, plus viewer-of-public-capability. Deny by default for publisher writes and nonpublic data.

**FR-072 — Agent/tool permission matrix.** Explicit allow rules per workspace, network, agent, peer and capability; enforcement in our gateway and invocation dispatcher. Current upstream issue #28 documents broader built-in tool exposure; never falsely imply upstream has fine-grained enforcement if it does not.

**FR-073 — Origins.** Exact origin comparison for bridge actions and embeds, default-deny peer origins, no arbitrary wildcard writes, secure redirection re-consent.

**FR-074 — Auth/secrets.** Encrypt server secrets where unavoidable; BYOK remains origin-scoped in browser; no logging/transmission to server, analytics or peers. Warn that page JavaScript on caller origin can access browser-storage keys; minimize third-party scripts, use CSP.

**FR-075 — Input validation.** Every network, action, condition, webhook and message uses strict schemas and size limits; no untrusted code execution from published network data. Optional coded bundles are disabled until true sandbox+integrity requirements met.

**FR-076 — Consent receipts.** Log approvals with destination, action/version, arguments digest/redacted summary, user/session, timestamp, request ID, provider receipt ID and outcome.

**FR-077 — Observability and privacy.** Telemetry redacts personal data, credentials, tokens and prompt content by default. Consent history, audit export and deletion controls.

**FR-078 — Abuse resistance.** Rate limit imports, graph execution, LLM calls, email, webhooks and workers; protect server fetches from SSRF and DNS rebinding; prevent cross-tenant access.

**FR-079 — Failure semantics.** Unknown-after-write is a distinct durable state; user sees instructions to verify with provider. Idempotency keys supported when provider contract permits.

**FR-080 — Lifecycle.** Delete account/workspace/watch and retained telemetry under documented retention and backup policies.

### 3.8 AI runtime intelligence, context, memory and prompt economics

> **Detailed mandatory contract:** `08_AI_RUNTIME_MEMORY_CONTEXT_CACHING.md`. These are integrated platform-wide engine behaviors, **not a fourth product or a replacement for the conforming Cognizant browser runtime**. Prompt caching is provider-capability dependent; user memory is opt-in and private context stays deny-by-default across network boundaries.

**FR-081 — Invocation context contract.** Typed, source-aware invocation context with permitted user request, scoped facts, authorized tools and private-context filtering; no credentials in model text.

**FR-082 — Context budgets.** Model-aware input/output/tool budgets, token/length estimates, runtime ceilings and clear overflow/failure behavior.

**FR-083 — Context selection and compaction.** Relevant history/facts only, bounded long conversations, optional attributable summaries, safety-critical state kept in typed records.

**FR-084 — Session conversation memory.** Bounded per-session dialogue memory with visible clear/save semantics; no hidden cross-site persistence.

**FR-085 — Durable task state.** Persist drafts, watches, graph state and action status independently from model chat; secure resume and revalidation.

**FR-086 — Opted-in user preferences.** Explicit, scoped saved preferences with view/edit/delete, retention and cross-workspace isolation.

**FR-087 — Public knowledge retrieval.** Provenance-based, permission-scoped public document/capability retrieval with freshness, revocation and injection protection.

**FR-088 — Prompt caching support.** Detect verified provider/model prompt-cache behavior; use stable reusable prefix where valid, expose measured usage only when reported; no promise of cache hits.

**FR-089 — Safe artifact and public-source caching.** Cache public, versioned network/metadata/approved observations with TTL/ETag/invalidation; never cache credentials or reuse mutable write authorization.

**FR-090 — Model capability compatibility.** Detect tool-calling, context, structured output, streaming, limits and supported inference; explicit error/fallback on incompatibility.

**FR-091 — Router and model switching.** Respect caller-selected model, router-only BYOK transfer, budget recomputation, peer non-override and user-authorized cross-router fallback.

**FR-092 — Agent run state machine.** Typed multi-agent run lifecycle, observable delegation/limits, cancellation, errors and exact unknown outcomes.

**FR-093 — Safe tool orchestration.** Typed schemas, tool permission enforcement, read-only parallelization where safe, write confirmation and unknown-outcome no-retry semantics.

**FR-094 — Context isolation at peers.** Deny full caller history, memory, user preference and private `sly_data` by default across peer boundaries; scoped exception only if verified allow policy.

**FR-095 — Structured planning, handoffs and checkpointing.** Agent-to-agent handoff of minimal permitted task data; resumable typed drafts, never autonomous side-effect replays.

**FR-096 — AI observability and usage reports.** Redacted per-run metrics for agent/tool/peer transitions, actual-versus-estimated tokens, costs and provider-reported cache metrics.

**FR-097 — Guarded CRUSE execution.** Generated UI drafts validated against allowed components; submission and execution remain separated by deterministic authorization and provider confirmation.

**FR-098 — Memory privacy and retention controls.** User deletion, scope/TTL enforcement, non-sharing to peers, authorization tests and cross-tenant retrieval isolation.

**FR-099 — Failure and fallback behavior.** Model/provider outage, streaming interruption, context overrun and invalid tool output produce truthful statuses and safe recovery.

**FR-100 — AI behavior evaluation.** Repeatable tests for history compaction, prompt caching, memory access, model routing, grounded tools, budget limits, injection resistance and end-to-end agent operations.

---
## 4. System architecture

### 4.1 Architecture in one picture

```mermaid
flowchart TD
    U[User or Developer] --> W[W3GENT Web App / Browser]
    W --> UI[Unified UI: Discover / Workspace / Capabilities / Watches]
    W --> R[Browser Agent Runtime - pinned website-enabled reference]
    R --> LLM[Selected LLM Router: Otari / BYOK]
    R --> LP[Local W3GENT Site Actions]
    R -- consent + CORS --> P[Remote Published Agent Networks]
    R -- origin-checked bridge + provider confirmation --> PA[Provider-owned Read / Write Actions]
    UI --> API[W3GENT Application API]
    API --> DB[(PostgreSQL)]
    API --> Q[Queue / Redis]
    Q --> WK[Scheduled Watch Worker]
    WK -- approved public read only --> FEED[Publisher Public State Feed or signed webhook]
    WK --> DB
    WK --> N[Notification Delivery]
    API --> CAT[Registered Provider / Capability Catalog]
    CAT --> NA[NANDA Adapter - optional discover/verify]
    UI --> ST[Neuro SAN Studio Import/Export Adapter]
    UI --> EMB[Action Links / Sandboxed Embeds / SDK]
    EMB -- provider-origin action flow --> PA
```

**Trust boundaries:** Browser runs the agents and holds BYOK. Hosted API stores workspaces, public capability metadata, subscriptions and sanitized traces. Worker reads only explicitly exposed public conditions. Partner writes always belong to provider's origin and auth/session. NANDA/Studio are pluggable integrations.

### 4.2 Proposed implementation stack (engineering defaults, not previously user-mandated)

| Layer | Recommended technology | Why |
|---|---|---|
| Monorepo | pnpm workspaces + TypeScript strict mode | Shared contracts between app, worker and SDK |
| Web SPA | React + Vite + TypeScript | Browser-first modules and static deploy; no unnecessary SSR complexity |
| UI | Tailwind CSS + accessible headless components (e.g. Radix), React Hook Form, Zod | Strong forms/CRUSE fallback, responsiveness, accessibility |
| Network graph | React Flow (`@xyflow/react`) | Proven editable graph canvas |
| Client data | TanStack Query; minimal local state store | Server-state cache; predictable UI state |
| API | Node >=22 / Fastify + Zod/OpenAPI | Explicit typed endpoints, plugins for auth/security |
| Database | PostgreSQL + Drizzle ORM migrations | Relational integrity, indexes, schema auditability |
| Watch jobs | Redis + BullMQ worker | Durable polling/retries, rate limiting, separate from browser agents |
| Event stream | Server-Sent Events initially; WebSocket only if needed | Live trace progress and alerts |
| Browser agent runtime | Vendor/pin Cognizant `skills/agentify-website/runtime/` | Has site actions and partner bridge; do not substitute upstream blindly |
| Testing | Vitest, Playwright, Node test runner, testcontainers if available | Unit/integration/real-browser conformance |
| Static hosting | Any HTTPS static/CDN host | Browser runtime bundle + public manifest/CORS |
| API/worker hosting | Any supported Node/Redis/Postgres provider | No cloud lock-in; AWS is optional |
| Emails | Replaceable email provider adapter | Opt-in notifications, no hardcoded provider |
| Observability | OpenTelemetry-compatible sanitized events | Instrumented diagnosis without leaking prompts/keys |

A coding agent may select equivalent libraries but **must preserve the boundaries, public protocol, tests, licensing and security properties**. Avoid needless frameworks, and do not introduce services without product need.

### 4.3 Runtime boundaries and real upstream behavior

Use the pinned **agentify-website** runtime copy because its checked-out documentation states it includes `website_*` local tools, peer linking and partner bridges. Upstream nsDeploy runtime may not expose the same behavior. Build W3GENT-owned adapters around documented runtime APIs; never overwrite minified/generated runtime internals casually.

**Official reference linking behavior, to verify against pinned commit:**

* Peer reference is exact network URL; same directory contains `agent-manifest.json` mapping network name to `hocon` artifact.
* Runtime fetches partner manifest/network/links after consent and runs partner network in **caller browser** on caller's model and budget.
* Partner's default model metadata cannot override caller's selected router; partner gets neither BYOK key nor caller-site actions.
* The website-enabled runtime's optional partner action bridge may share **explicitly opted-in reads** in a partner-owned frame and **writes** in a provider-owned window with its own form and confirmation. No bridge means no partner website actions.
* The published network data is untrusted instructions. A peer manifest alone cannot be treated as verified or allowed to execute arbitrary scripts.
* Use an exact `callerOrigins` list for writes; public `"*"` reads only for genuinely public facts if publisher permits.
* Current reference examples are in-memory demos, **not real external booking/order services**.

**Potential runtime-version caveat:** The authoritative MVP profile defines declarative peer graph loading but cross-origin action transport is an extension. W3GENT must detect which bridge functionality is supported and gracefully report unsupported rather than claim universal action execution. Pin and test the actual supported protocol.

### 4.4 Execution planes

**Plane A: Browser agent orchestration**
* Loads validated public network definitions.
* Sends prompts and model requests to selected LLM router.
* Invokes registered local site actions and approved peer networks.
* Emits redacted events to browser UI and, if opted in, server activity log.
* Owns consent prompts and call limits.
* Stops on closed tab; no invisible always-running BYOK agent.

**Plane B: Public capability interop**
* Catalog of capability contracts for participating publishers.
* Browser action-link/embed flows and authorized provider bridge.
* Form generation and reliable provider receipt reporting.
* Versions, origin policies, capability availability and revocation.

**Plane C: Durable hosted services**
* Identity, workspace state, provider capability index, watches, rate policies.
* Polls provider-approved public read endpoints or accepts signed events.
* Creates match notifications, not hidden writes.
* Stores event history, dedupe tokens and audit metadata.

### 4.5 Required project structure

```text
w3gent/
├── README.md
├── LICENSE
├── CONTRIBUTING.md
├── SECURITY.md
├── CODE_OF_CONDUCT.md
├── pnpm-workspace.yaml
├── package.json
├── .env.example
├── .github/workflows/{ci.yml,security.yml}
├── apps/
│   ├── web/                   # One unified W3GENT app + public agentic site
│   │   ├── public/{agent-manifest.json,links.json,w3gent.network.json}
│   │   ├── public/runtime/   # pinned, attributed website-capable runtime files
│   │   ├── src/{app,pages,components,features,lib,agent-runtime}
│   │   └── tests/
│   ├── api/                   # auth, workspaces, policies, catalogs, traces, watches
│   │   ├── src/{routes,services,db,auth,policies,adapters,events}
│   │   └── tests/
│   └── worker/                # scheduled condition checks, dedupe, notifications
│       ├── src/{jobs,pollers,matching,notifications}
│       └── tests/
├── packages/
│   ├── protocol/              # shared schemas, types, validator, normalized errors
│   ├── provider-sdk/          # publisher onboarding, bridge, action/monitorable helper
│   ├── embed/                 # safe action widget/embed bootstrap
│   ├── browser-adapter/       # pinned runtime integration + consent/trace hooks
│   ├── studio-adapter/        # HOCON import/export interoperability
│   ├── nanda-adapter/         # documented discovery/identity interface
│   └── ui/                    # shared accessible components / CRUSE renderers
├── fixtures/
│   ├── provider-events-a/     # distinct-origin real persisted event provider
│   ├── provider-events-b/     # independent second origin
│   ├── malformed-networks/
│   └── simulated-router/      # deterministic local mock for tests only
├── docs/
│   ├── architecture.md
│   ├── security-model.md
│   ├── provider-guide.md
│   ├── embed-guide.md
│   ├── supported-spec-profile.md
│   ├── API.md
│   ├── data-dictionary.md
│   ├── deployment.md
│   ├── troubleshooting.md
│   ├── conformance-report.md
│   └── upstream-compatibility.md
└── scripts/{seed-fixtures.mjs,verify-conformance.mjs,check-links.mjs}
```

### 4.6 Development, staging and production

* `localhost` development may use HTTP and multiple distinct loopback hostnames (`127.0.0.1`, `localhost`, `[::1]`) for origin tests. Reference runtime may mirror BYOK profiles to host cookies on loopback; **avoid using the same hostname across untrusted local providers**, even if ports differ.
* Production requires HTTPS, separate provider domains/origins for cross-origin test, CORS only on intended public artifacts, and origin-checked bridge calls.
* Public site must serve its own **fully conforming** manifest, resolved agent definition and runtime even if the backend is down; error states can gracefully disable network-dependent functions.
* Document privacy policies and make the source repository public with reproducible setup and test commands.

---

## 5. Canonical domain model

Every capability shares one schema and unique ID across all UI areas. This is how we avoid three disconnected products.

### 5.1 Entities

| Entity | Required fields and semantics |
|---|---|
| `User` | `id`, email/identity, created time, preferences, notification settings |
| `Workspace` | `id`, name, owner, visibility, members, runtime config pointer, created/updated time |
| `Provider` | `id`, declared name, canonical origin, identity verification state, publisher owner, source URLs, last check |
| `AgentNetwork` | `id`, provider ID, network name, full exact network URL, manifest URL, definition URL, front agent, schema hash, published version, validation status |
| `AgentNode` | network ID, agent unique name, function schema, instructions hash, callable references |
| `Connection` | workspace ID, caller network ID, peer network ID, exact peer URL, approval/policy, status and last test |
| `Capability` | `id`, provider ID, network ID, exact action name, version, description, effect, input/output schemas, allowed origins, bridge/MCP executor, eligibility status |
| `WatchableSource` | capability/provider ID, public read endpoint or signed event topic, safe fields/schema, check cadence, availability and quota |
| `ShareLink` | capability ID/version, unguessable slug, policy, expiry, status and publisher owner |
| `EmbedConfiguration` | capability ID/version, allowed embedding origins, style config, status and keys limited to public identifiers |
| `Watch` | user/workspace, source, typed condition JSON, cadence, status, delivery channels, last match, cooldown, next check |
| `Observation` | watch/source, observed-at, provider timestamp, safe normalized payload, data hash, source version, status |
| `Notification` | user, watch, triggered observation, type, delivery state, dedupe key, created/read time |
| `ActionAttempt` | capability, user/session, request ID, provider origin, input digest, consent state, execution state, idempotency key |
| `Receipt` | action attempt, provider receipt ID, provider-declared result, verification level, issued-at, schema/version |
| `TraceRun` / `TraceEvent` | session or test-run metadata, sanitized event list, error class, correlation ID, runtime version |
| `Approval` | actor/session, exact destination/action/version, decision, timestamp, expiry/scope, digest (not secrets) |
| `ArtifactVersion` | publisher, kind, URI, SHA-256, fetch time, first seen time, change class |

### 5.2 Shared status enums

```ts
type ValidationStatus =
  | 'unverified' | 'valid' | 'invalid' | 'unreachable' | 'blocked' | 'stale';
type ConnectionStatus =
  | 'untested' | 'approved' | 'working' | 'degraded' | 'denied' | 'failed';
type CapabilityEffect = 'read' | 'write' | 'irreversible';
type CapabilityStatus = 'draft' | 'published' | 'paused' | 'revoked';
type WatchStatus = 'active' | 'paused' | 'matched' | 'completed' | 'error' | 'deleted';
type ActionAttemptStatus =
  | 'proposed' | 'awaiting_consent' | 'awaiting_provider' | 'executing'
  | 'confirmed' | 'rejected' | 'cancelled' | 'failed' | 'unknown';
type VerificationLevel =
  | 'provider_signed' | 'provider_origin_observed' | 'self_reported_unverified';
```

Do **not** collapse `confirmed` and `unknown`. A 200 response may confirm a request was received, not that a business action succeeded.

### 5.3 PostgreSQL schema — minimum model

The ORM should generate the production DDL with migrations. The following is the required relational shape, not a complete copy-paste migration (supporting indexes, constraints and RLS/authorization implementation still required):

```sql
CREATE TABLE users (
 id UUID PRIMARY KEY, email TEXT UNIQUE NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE workspaces (
 id UUID PRIMARY KEY, owner_id UUID NOT NULL REFERENCES users(id),
 name TEXT NOT NULL, visibility TEXT NOT NULL DEFAULT 'private',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE workspace_members (
 workspace_id UUID NOT NULL REFERENCES workspaces(id),
 user_id UUID NOT NULL REFERENCES users(id), role TEXT NOT NULL,
 PRIMARY KEY(workspace_id,user_id)
);
CREATE TABLE providers (
 id UUID PRIMARY KEY, canonical_origin TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 owner_id UUID REFERENCES users(id), verification_state TEXT NOT NULL DEFAULT 'unverified',
 discovered_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_checked_at TIMESTAMPTZ
);
CREATE TABLE networks (
 id UUID PRIMARY KEY, provider_id UUID NOT NULL REFERENCES providers(id),
 network_name TEXT NOT NULL, network_url TEXT NOT NULL UNIQUE,
 manifest_url TEXT NOT NULL, definition_url TEXT NOT NULL, front_agent TEXT NOT NULL,
 definition_sha256 CHAR(64), validation_status TEXT NOT NULL DEFAULT 'unverified',
 last_checked_at TIMESTAMPTZ, UNIQUE(provider_id,network_name)
);
CREATE TABLE capabilities (
 id UUID PRIMARY KEY, provider_id UUID NOT NULL REFERENCES providers(id),
 network_id UUID NOT NULL REFERENCES networks(id), action_name TEXT NOT NULL,
 version TEXT NOT NULL, description TEXT NOT NULL, effect TEXT NOT NULL,
 input_schema JSONB NOT NULL, output_schema JSONB,
 executor JSONB NOT NULL, allowed_origins JSONB NOT NULL DEFAULT '[]',
 policy JSONB NOT NULL DEFAULT '{}', state TEXT NOT NULL DEFAULT 'draft',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(provider_id,action_name,version)
);
CREATE TABLE connections (
 id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id),
 caller_network_id UUID NOT NULL REFERENCES networks(id),
 peer_network_id UUID NOT NULL REFERENCES networks(id),
 status TEXT NOT NULL DEFAULT 'untested', policy JSONB NOT NULL DEFAULT '{}',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(workspace_id,caller_network_id,peer_network_id)
);
CREATE TABLE watchable_sources (
 id UUID PRIMARY KEY, capability_id UUID REFERENCES capabilities(id),
 provider_id UUID NOT NULL REFERENCES providers(id),
 public_feed_url TEXT, webhook_topic TEXT, safe_schema JSONB NOT NULL,
 min_interval_seconds INT NOT NULL DEFAULT 300,
 state TEXT NOT NULL DEFAULT 'active',
 CHECK (public_feed_url IS NOT NULL OR webhook_topic IS NOT NULL)
);
CREATE TABLE watches (
 id UUID PRIMARY KEY, owner_id UUID NOT NULL REFERENCES users(id),
 source_id UUID NOT NULL REFERENCES watchable_sources(id),
 followup_capability_id UUID REFERENCES capabilities(id),
 condition JSONB NOT NULL, status TEXT NOT NULL DEFAULT 'active',
 interval_seconds INT NOT NULL, cooldown_seconds INT NOT NULL DEFAULT 3600,
 last_observation_hash TEXT, last_checked_at TIMESTAMPTZ,
 next_check_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE observations (
 id UUID PRIMARY KEY, source_id UUID NOT NULL REFERENCES watchable_sources(id),
 observed_at TIMESTAMPTZ NOT NULL, provider_timestamp TIMESTAMPTZ,
 safe_payload JSONB NOT NULL, payload_sha256 CHAR(64) NOT NULL,
 status TEXT NOT NULL, CHECK (status IN ('fresh','stale','error'))
);
CREATE TABLE notifications (
 id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id),
 watch_id UUID NOT NULL REFERENCES watches(id),
 observation_id UUID REFERENCES observations(id),
 dedupe_key TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'unread',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE action_attempts (
 id UUID PRIMARY KEY, capability_id UUID NOT NULL REFERENCES capabilities(id),
 user_id UUID REFERENCES users(id), request_id TEXT NOT NULL UNIQUE,
 args_sha256 CHAR(64) NOT NULL, status TEXT NOT NULL DEFAULT 'proposed',
 approved_at TIMESTAMPTZ, completed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE receipts (
 id UUID PRIMARY KEY, action_attempt_id UUID NOT NULL UNIQUE REFERENCES action_attempts(id),
 provider_receipt_id TEXT, result JSONB NOT NULL, verification_level TEXT NOT NULL,
 issued_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE trace_runs (
 id UUID PRIMARY KEY, workspace_id UUID REFERENCES workspaces(id),
 actor_id UUID REFERENCES users(id), kind TEXT NOT NULL,
 runtime_version TEXT, status TEXT NOT NULL, started_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE trace_events (
 id UUID PRIMARY KEY, run_id UUID NOT NULL REFERENCES trace_runs(id),
 event_index INT NOT NULL, event_type TEXT NOT NULL,
 public_metadata JSONB NOT NULL DEFAULT '{}', occurred_at TIMESTAMPTZ NOT NULL,
 UNIQUE(run_id,event_index)
);
CREATE INDEX idx_watches_due ON watches (next_check_at) WHERE status='active';
CREATE INDEX idx_notifications_user_time ON notifications (user_id,created_at DESC);
CREATE INDEX idx_events_run ON trace_events (run_id,event_index);
```

**Production migration requirements:** also add `share_links`, `embed_configurations`, `approvals`, `artifact_versions`, access/ownership records, audit deletion markers, row-level authorization enforced at API layer (and PostgreSQL RLS if selected), timezone handling, schema JSON size constraints, and cleanup/retention jobs. No endpoint may rely on a client-supplied owner ID for authorization.

### 5.4 Ownership and security invariants

* One provider belongs to one canonical HTTPS origin; publisher identity and edit rights require domain or signed ownership proof.
* Capability ownership derives from provider, not W3GENT user input.
* `Connection` can exist as design intent before test, but must remain `untested` until proven.
* A watch cannot exist without an **approved watchable source** with explicit fields and rate policy.
* An action attempt references an immutable capability version and exact provider origin.
* Trace events never store `Authorization`, cookies, raw prompts by default, payment details or unredacted personal inputs.
* Reusing a capability does not copy its execution handler to W3GENT; execution remains owned by provider.

---

## 6. Proposed W3GENT capability extension (publisher opt-in)

The official Cognizant MVP defines how to publish a portable agent network, but **does not mandate a common public condition feed or general embeddable action card**. W3GENT proposes a separately versioned, optional, inspectable convention. Do **not** present this as official Neuro SAN/HOCON schema.

### 6.1 Publication layout

Existing required files remain unchanged and conforming:

```text
https://provider.example/
  agent-manifest.json                    # official
  provider_network.network.json          # official resolved network data
  links.json                             # official
  bridge/action-bridge.html              # optional documented peer bridge
  w3gent-capabilities.json               # OPTIONAL W3GENT extension
  .well-known/w3gent.json                # OPTIONAL pointer/identity metadata
```

Discovery of extension may be user-supplied, advertised in an **optional namespaced manifest metadata block** where tolerated, or linked via `.well-known/w3gent.json`. Never modify canonical parser behavior just to load this file. The extension must have its own explicit schema and version.

### 6.2 Example public capability document

```json
{
  "schema": "https://w3gent.example/schemas/capabilities/v1.json",
  "version": "w3gent.capabilities/v1",
  "provider": {
    "name": "Example Events Provider A",
    "origin": "https://events-a.example",
    "network_url": "https://events-a.example/events_assistant"
  },
  "capabilities": [
    {
      "id": "event_availability_read",
      "name": "Read available workshop seats",
      "description": "Returns availability from the provider's actual persistent store",
      "version": "1.0.0",
      "effect": "read",
      "action_name": "get_workshop_availability",
      "executor": {"kind": "provider_bridge", "bridge_url": "https://events-a.example/bridge/action-bridge.html"},
      "input_schema": {
        "type": "object",
        "additionalProperties": false,
        "required": ["workshop_id"],
        "properties": {"workshop_id": {"type": "string", "maxLength": 80}}
      },
      "output_schema": {
        "type": "object",
        "additionalProperties": false,
        "required": ["workshop_id", "available_seats", "price_minor", "currency", "observed_at"],
        "properties": {
          "workshop_id": {"type": "string"},
          "available_seats": {"type": "integer", "minimum": 0},
          "price_minor": {"type": "integer", "minimum": 0},
          "currency": {"type": "string", "minLength": 3, "maxLength": 3},
          "observed_at": {"type": "string", "format": "date-time"}
        }
      },
      "allowed_caller_origins": ["https://w3gent.example"],
      "watch": {
        "public": true,
        "feed_url": "https://events-a.example/public/availability.json",
        "min_poll_interval_seconds": 300,
        "safe_fields": ["workshop_id", "available_seats", "price_minor", "currency", "observed_at"],
        "followup_action": "register_workshop"
      }
    },
    {
      "id": "register_workshop",
      "name": "Register for a workshop",
      "version": "1.0.0",
      "description": "Authenticated, user-confirmed registration on the provider's domain",
      "effect": "irreversible",
      "action_name": "register_workshop",
      "executor": {"kind": "provider_window", "launch_url": "https://events-a.example/registration"},
      "input_schema": {
        "type": "object", "additionalProperties": false,
        "required": ["workshop_id", "seats"],
        "properties": {
          "workshop_id": {"type": "string"},
          "seats": {"type": "integer", "minimum": 1, "maximum": 4}
        }
      },
      "allowed_caller_origins": ["https://w3gent.example"],
      "confirmation": "provider_origin_required",
      "idempotency": "provider_supported"
    }
  ]
}
```

All URLs above use `.example` as illustrative placeholders. Replace with **real** configured HTTPS origins before deployment. `schema` points to our published JSON Schema once created; never ship a dangling reference. A public monitor feed must be narrow and intentionally published. Do not expose personal bookings, emails or tokens in it. A provider may choose to publish *only* a read capability and no write; UI must respect that.

### 6.3 Capability contract requirements

* `id`, `version`, `effect`, `action_name`, input schema and executor are immutable per published version.
* `effect` determines confirmation and authorization but never alone grants permissions.
* `watch` is optional and allowed only for public, safe, explicitly published read data.
* `allowed_caller_origins` is enforced by provider-owned runtime/bridge. W3GENT's own policy is an additional restriction.
* Watch feed must include source-time/freshness and rate constraints; avoid unbounded scans.
* Provider action must declare if receipt is signed, provider-origin-confirmed or unverified.
* Cross-origin writes must never allow wildcard origins, nor process sensitive personal inputs through caller chat when provider form can collect them.
* Use `https:` (or loopback HTTP in dev) and reject arbitrary JS code in metadata.
* A publisher can revoke a version; W3GENT caches are invalidated and existing embeds disable it.

### 6.4 Reusable embed contract

**Embed HTML:**

```html
<iframe
  src="https://w3gent.example/embed/SHARE_TOKEN"
  title="Provider action via W3GENT"
  loading="lazy"
  referrerpolicy="strict-origin-when-cross-origin"
  sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
></iframe>
```

The iframe is hosted by W3GENT and **is not a license to bypass the provider's authentication**. Prefer top-level/open-in-provider for sensitive writes. Set a strict `frame-ancestors` policy for which embedding origins are allowed. Verify both origin and nonce on any message. Tokens identify public capability/share config, **not credentials**. Do not enable `allow-same-origin` together with scripts on an untrusted same-origin document; keep untrusted content isolated.

**Embedding event messages (illustrative W3GENT-defined envelope):**

```json
{
  "protocol": "w3gent.embed/v1",
  "type": "action.result",
  "session_id": "random-opaque-session-id",
  "nonce": "random-one-time-nonce",
  "share_id": "public-share-token",
  "payload": {
    "status": "confirmed",
    "provider_origin": "https://events-a.example",
    "provider_receipt_id": "example-receipt-123",
    "verification_level": "provider_origin_observed"
  }
}
```

The host page must not trust a postMessage merely because it contains a `confirmed` string; sender origin, source window, nonce, provider confirmation state and message schema must all be checked. Prefer keeping business receipts within W3GENT secure application context. A source page must not learn user secrets through embedding events.

---
## 7. Backend API, application events and validation contracts

API prefix: `/api/v1`. Return `application/json`. OpenAPI 3.1 document and Zod schemas must be generated/tested from one source of truth. Every authenticated route checks session and workspace/publisher ownership server-side. Public reads use restricted data projections. All mutating endpoints must support anti-CSRF and rate limits appropriate to the auth mechanism.

### 7.1 API endpoint inventory

| Method + path | Role | Returns / side effects |
|---|---|---|
| `GET /health` | ops | readiness and dependency state (no secret configuration) |
| `GET /api/v1/me` | signed-in user | current identity and account settings |
| `GET/POST /api/v1/workspaces` | user | list/create workspace |
| `GET/PATCH/DELETE /api/v1/workspaces/:id` | permitted member | details/update/delete |
| `GET/POST /api/v1/workspaces/:id/connections` | owner/editor | connection graph and records |
| `DELETE /api/v1/workspaces/:id/connections/:connectionId` | owner/editor | remove connection and invalidate tests |
| `POST /api/v1/providers/inspect` | user, rate-limited | browser-supplied inspected artifact metadata; server recomputes hashes and validates data, not a CORS bypass |
| `GET /api/v1/providers` | user/public subset | filter/sort provider catalog |
| `GET /api/v1/providers/:id` | public | provider details with verification state |
| `POST /api/v1/providers/claim` | publisher | start ownership verification challenge |
| `POST /api/v1/providers/:id/verify-claim` | publisher | verify challenge via controlled DNS/HTTPS proof |
| `GET /api/v1/networks/:id` | user/public subset | sanitized network metadata, nodes, hashes |
| `GET /api/v1/capabilities` | user/public subset | eligible, typed capabilities with source and verified status |
| `GET /api/v1/capabilities/:id` | public | read-only public action details/policy |
| `POST /api/v1/capabilities` | verified publisher | register W3GENT extension contract after provenance checks |
| `PATCH /api/v1/capabilities/:id` | verified publisher | pause/revoke non-immutable metadata; new versions for contract changes |
| `POST /api/v1/shares` | publisher/editor as permitted | generate capability-version-specific action link |
| `GET /api/v1/shares/:slug` | public | safe embed configuration, revoked/expiry state |
| `DELETE /api/v1/shares/:slug` | owner | revoke link |
| `GET /api/v1/watchable-sources` | user/public subset | approved public condition sources |
| `GET/POST /api/v1/watches` | signed-in user | list/create watch |
| `GET/PATCH/DELETE /api/v1/watches/:id` | watch owner | inspect/edit/pause/resume/delete watch |
| `POST /api/v1/watches/:id/check-now` | owner, throttled | enqueue one public read, never bypass cadence quotas |
| `GET /api/v1/watches/:id/history` | owner | source observations/matches/errors, redacted |
| `GET /api/v1/notifications` | owner | paginated alerts |
| `PATCH /api/v1/notifications/:id` | owner | mark read/dismissed |
| `POST /api/v1/action-attempts` | user/session | immutable proposed action review record; no remote side effect |
| `POST /api/v1/action-attempts/:id/ack` | current user | record reviewed/consented **intent**, not provider success |
| `POST /api/v1/action-attempts/:id/receipt` | verified client/provider channel | attach provider result with verification level; reject forged success |
| `GET /api/v1/action-attempts/:id` | owner | status and actual receipt/evidence |
| `GET /api/v1/traces` | permitted user | paginated sanitized runs |
| `POST /api/v1/traces` | client + explicit opt-in | append validated redacted runtime events |
| `GET /api/v1/traces/:id/events` | owner/authorized viewer | ordered trace events |
| `POST /api/v1/exports` | workspace editor | build/validate/export conforming package from approved config |
| `GET /api/v1/exports/:id` | owner | status/download once built |
| `GET /api/v1/integrations/nanda/status` | user | adapter configuration/health, no fake search results |
| `GET /api/v1/settings/security` | owner | security consent/permission settings without secrets |
| `GET /api/v1/settings/notifications` | owner | notification preferences |
| `PATCH /api/v1/settings/notifications` | owner | update opt-ins and quiet hours |

A **public, non-authenticated action embed** can be viewed, but it must not gain an implicit identity/permission to execute a restricted provider action. Explicit user sign-in or provider-controlled authorization is still required.

### 7.2 Standard error envelope

```json
{
  "error": {
    "code": "PEER_ORIGIN_DENIED",
    "message": "This website has not been approved for this connection.",
    "category": "consent",
    "retryable": false,
    "request_id": "req_opaque_id",
    "details": {"origin": "https://provider.example"}
  }
}
```

Codes must include: `VALIDATION_FAILED`, `MANIFEST_NOT_FOUND`, `NETWORK_NOT_FOUND`, `INVALID_NETWORK`, `CORS_BLOCKED`, `PEER_ORIGIN_DENIED`, `CONSENT_DENIED`, `ROUTER_UNAVAILABLE`, `MODEL_KEY_REQUIRED`, `MCP_AUTH_REQUIRED`, `ACTION_UNSUPPORTED`, `ACTION_NOT_AUTHORIZED`, `ACTION_STALE`, `ACTION_UNKNOWN_OUTCOME`, `WATCH_SOURCE_UNAVAILABLE`, `WATCH_RATE_LIMITED`, `WATCH_CONDITION_INVALID`, `SOURCE_NOT_PUBLIC`, `PROVIDER_REVOKED`, `QUOTA_EXCEEDED`, `UPSTREAM_TIMEOUT`, `INTERNAL_ERROR`.

Error categories: `network`, `validation`, `authorization`, `consent`, `inference`, `provider`, `monitoring`, `rate_limit`, `internal`. User-facing explanations are helpful and nontechnical; technical detail is available in an optional diagnostic panel without sensitive payloads.

### 7.3 Example watch request

```json
{
  "source_id": "uuid-of-publisher-approved-source",
  "followup_capability_id": "uuid-of-provider-confirmed-registration-action",
  "condition": {
    "all": [
      {"field": "available_seats", "operator": "gte", "value": 1},
      {"field": "price_minor", "operator": "lte", "value": 50000},
      {"field": "currency", "operator": "equals", "value": "INR"}
    ]
  },
  "interval_seconds": 600,
  "cooldown_seconds": 3600,
  "notification_channels": ["in_app", "email"],
  "on_match": "notify_and_continue"
}
```

Validate condition field against provider's `safe_schema` allowlist. Validate operator compatibility (`gte` only for numerical/date as appropriate), numeric min/max, maximum nesting depth, maximum number of predicates and input size. Convert currency **only through a separately defined, transparent exchange-rate service**; don't silently compare INR values with USD. `price_minor` is currency minor units. Date/time must use ISO 8601 and explicit timezone.

### 7.4 Watch state machine

```mermaid
stateDiagram-v2
    [*] --> Active: create/enable
    Active --> Checking: scheduled poll
    Checking --> Active: no match, healthy
    Checking --> Matched: condition satisfied
    Matched --> Active: notify and continue
    Matched --> Completed: one-shot watch
    Checking --> Error: failed/stale feed
    Error --> Active: retry successful
    Active --> Paused: user pauses
    Paused --> Active: user resumes
    Active --> Deleted: user deletes
    Paused --> Deleted: user deletes
    Completed --> Deleted: user deletes
```

* A watch is **matched** only on valid, fresh, provider-sourced data. Transport errors are not matches.
* Poller must enforce provider minimum cadence and user/platform quotas; dynamic backoff with jitter on errors, respecting `Retry-After`.
* Deduplicate identical notifications by `(watch_id, observation hash, match-state transition)`, not only on timestamps.
* Match notifications must have freshness/expiry notes and revalidate before action.
* Poll cancellation and deletion remove future scheduled jobs; no unbounded retries.

### 7.5 Action attempt state machine

```mermaid
stateDiagram-v2
    [*] --> Proposed
    Proposed --> AwaitingConsent
    AwaitingConsent --> Cancelled: user declines
    AwaitingConsent --> AwaitingProvider: user approves
    AwaitingProvider --> Executing: provider begins
    Executing --> Confirmed: valid provider receipt
    Executing --> Failed: verified no-side-effect failure
    Executing --> Unknown: timeout after potential write
    AwaitingProvider --> Cancelled: user cancels before write
    Unknown --> Confirmed: verified provider status lookup
    Unknown --> Failed: provider verifies no action occurred
```

No automatic retry of `Unknown`. A provider may support lookup by idempotency key/status API; only its own contract should determine whether a retry is safe.

### 7.6 Trace event schema

```ts
interface TraceEvent {
  schema: 'w3gent.trace/v1';
  runId: string;
  seq: number;
  at: string; // ISO 8601
  type:
    | 'network.fetch.start' | 'network.fetch.ok' | 'network.validation.fail'
    | 'consent.request' | 'consent.allow' | 'consent.deny'
    | 'agent.start' | 'agent.complete' | 'tool.proposed' | 'tool.complete'
    | 'mcp.contact' | 'provider.action.pending' | 'provider.action.confirmed'
    | 'provider.action.unknown' | 'model.request' | 'model.error'
    | 'budget.exceeded' | 'run.complete' | 'run.error';
  actor: { kind: 'agent' | 'user' | 'runtime' | 'provider'; id?: string };
  target?: { origin?: string; network?: string; capability?: string };
  durationMs?: number;
  status?: 'ok' | 'error' | 'unknown';
  metadata: Record<string, unknown>; // strict whitelist and redaction
}
```

The instrumentation adapter should prefer documented event hooks. If upstream runtime lacks stable hooks, wrap public integration surfaces at the W3GENT boundary and document incomplete observability; avoid fragile private-method monkey-patching as production security enforcement.

### 7.7 Provider event ingestion (optional extension)

Signed webhooks may replace polling when provider opts in. Validate signature, exact provider identity, timestamp tolerance, replay nonce, schema and rate limit. Do not trust an unsigned generic event claiming `available_seats = 10`. Replay/duplicate events should produce at most one notification. An action after event must still perform live revalidation.

---

## 8. Browser execution, publication and peer integration details

### 8.1 W3GENT is itself an agentic website

Serve these **public** files from W3GENT's own HTTPS origin, with CORS access per specification:

```text
/agent-manifest.json
/w3gent.network.json
/links.json
/runtime/index.js
/runtime/... (pinned runtime bundle dependencies)
```

The top-level network must genuinely interact with W3GENT's UI/state through registered site actions: search providers, inspect a network, add a connection, run a **permitted** test, create a reusable action configuration, create a watch, show a trace. Use confirmations for mutations and no hidden side effects.

Sample manifest **shape** (validate against pinned builder; model config is a hint and requires actual runtime setup):

```json
{
  "brand": "W3GENT",
  "networks": [
    {
      "name": "w3gent_engine",
      "front_man": "front_coordinator",
      "hocon": "./w3gent.network.json",
      "description": "Discover, connect, inspect, reuse and watch capabilities on participating agentic websites."
    }
  ],
  "llm_router": {
    "base_url": "https://api.otari.ai/api/v1",
    "byok_router": "https://api.otari.ai/api/v1",
    "mock": false
  },
  "peer_policy": {"mode": "closed", "note": "Per-origin consent and explicit allowed peer policy."},
  "allowed_peers": [],
  "actions": {
    "version": 1,
    "module": "./site-actions.js",
    "agentTools": [
      "search_capabilities",
      "get_workspace_state",
      "propose_connection",
      "run_connection_test",
      "prepare_capability_share",
      "create_watch"
    ]
  }
}
```

**Important:** The manifest above is a *design starting point*, not a guaranteed complete generated bundle. The actual builder may require additional `deployment`, `linking`, `bridge`, `theme`, `agent_mcp` and protocol fields. Generate using the pinned official template/build tool, then validate every field and URL. `allowed_peers` remains empty until specific approved origins are configured; user-added peers need documented runtime-binding support and separate explicit policy. Do not set `peer_policy: open` to bypass checks.

### 8.2 W3GENT front agent and specialist definitions

Proposed network structure:

* `front_coordinator`: route intent, summarize results; no direct unrestricted remote writes.
* `network_specialist`: import/validate public networks and analyze connection policies.
* `capability_specialist`: identify compatible exported site actions and build user-reviewed share configurations.
* `watch_specialist`: map user intent into validated typed condition proposals; create watch only after approval.
* `diagnostics_specialist`: analyze sanitized trace events and propose safe reproduction/fixes.

Each agent has `name`, `function.description`, `function.parameters` (JSON Schema), grounded instructions, and list of allowed downstream agents/tool references. Define output schema where supported. Use `sly_data` explicit allow rules for any private structured context; deny cross-site by default. One front agent can delegate to multiple specialists; avoid unnecessary nested delegation.

**Upstream implementation note:** The reference skill's default design favors one front agent owning `website_*` tools. Issue #28 records that tool exposure to all internal agents may be too broad in some versions. W3GENT must enforce a separate **capability policy gate** at tool execution and/or use dedicated constrained network instances, and test unauthorized subagent access. Do not assume setting a tools list alone is a security barrier if runtime behavior says otherwise.

### 8.3 Linking to a partner by URL

* Respect exact site-base + final network name semantics, e.g. `https://partner.example/agents/ticket_network` resolves manifest at `https://partner.example/agents/agent-manifest.json`.
* After user approval, fetch manifest and declared network definition with browser CORS; follow redirects only under destination consent/policy rules.
* Exact network name or fail. Validate before model use.
* Use selected caller router/model. Never copy the router key into peer network, remote request, URL, trace or local action args.
* Apply max depth, agent invocations, remote calls, elapsed time and concurrency. Detect cycles without incorrectly forbidding legitimate repeated invocation.
* Show peer network metadata, unknown security posture and any bridge actions it exposes.
* A peer's ordinary agent text answer is not authorization to invoke a remote write.

### 8.4 Bridge actions and consent protocol

A provider must opt in to its own exposed read or write via the pinned reference bridge (or documented authenticated endpoint). For cross-site write via reference bridge:

1. Caller UI shows approved network and intended destination.
2. Runtime asks prior contact permission when needed.
3. Partner reads may run via approved provider-owned frame with strict `callerOrigins` and read-only data scope.
4. To write, caller shows provider name and an **Open Provider** action; provider-owned window captures sensitive data and final confirmation.
5. Provider authenticates, validates, checks price/version/state, executes its own action and returns a narrowly scoped receipt.
6. Caller displays `confirmed`, `cancelled`, `failed`, or `unknown` accurately.

Where W3GENT serves a shareable embed, it may present an initial safe form and schema-driven explanation, but must not bypass the provider's last-mile authentication/confirmation or expose private inputs to other agents.

### 8.5 MCP and WebMCP

* **MCP:** Treat third-party MCP as a separate remote service needing contact consent and, if authenticated, endpoint-scoped OAuth/authorization. MCP credentials are **not** the user's Otari BYOK key.
* Do not send an MCP token to unrelated tools or the peer's prompt.
* **WebMCP:** Experimental browser-facing integration, supported as a feature-detected adapter only. It must not be a hard runtime requirement, and browser fallbacks must remain fully functional.
* Version-specific WebMCP APIs may use `document.modelContext`/`navigator.modelContext` differences; verify current documentation and tests. Never assume production browser availability.

### 8.6 CRUSE interface requirements

Required dynamic components: form, choice, table, action-review card, result/receipt card, alert configuration and diagnostic summary. Render through the pinned runtime's supported CRUSE interface only after schema validation and sanitization; no injected arbitrary HTML/scripts. If selected CRUSE variant isn't supported, fall back to deterministic application UI. Track whether a form is `proposal`, `draft`, `ready_for_review`, or `executed`.

---

## 9. Detailed user interface page specification

### 9.1 Overview `/app`

* Summary counters: imported networks, verified connections, published capabilities, active watches, alerts needing attention, recent failures.
* Quick start actions: **Import a network**, **Create a capability**, **Create a watch**, **Open workspace**.
* Activity feed ordered by real event time; show source and confidence/verification level.
* Empty state explains what an agentic network URL is and links to official docs and first-party fixture examples.
* Anonymous landing page `/` explains product in one clear sentence with two entry paths: **Build with W3GENT** and **Use capabilities**. Both lead into the same product.

### 9.2 Discover `/app/discover`

* Large URL/search bar with switch between **Search** and **Import exact network URL**.
* Results show provider origin, published network name, capability summaries, verified/unverified status, last check and import action.
* Detail drawer displays manifest/network structure, origin policy, optional NANDA identity info, artifact hash, real protocol validation status.
* Import flow asks consent before browser fetch; readable errors with repair suggestion.

### 9.3 Workspace `/app/workspaces/:id`

* Canvas with agent, peer, MCP, website action, watch source nodes; edges have labels `invokes`, `shares read`, `shares write`, `monitors` and distinct permission visual states.
* Left catalog panel for adding validated network/agent nodes; right inspector for schemas, policies, origin, latest test.
* Toolbar: **Add network**, **Connect**, **Test**, **View trace**, **Export**, **Undo/Redo**, **Auto-layout**, **Fit**.
* Dedicated run view overlays animated sequence of *actual* observed steps; never fake transitions.
* Diagnostic pane: event list, selected error details, proposed fixes and actual validation evidence.
* Export wizard produces source files, checks, license attributions and hosting guide. Preview generated files before download.

### 9.4 Capabilities `/app/capabilities`

* Table/filter by publisher, read/write, reusable, watchable, verification status and model requirements.
* Capability detail `/app/capabilities/:id` shows exact provider domain, read/write impact, input fields, allowed origins, schema version, author, availability, real tests, share preview.
* Action publishing wizard for verified site owners: import action → describe → schema validate → configure effects/policies → test → publish → create share URL/embed snippet.
* Link/embed preview uses sandboxed browser view with provider-origin writes clearly disclosed.

### 9.5 Watches `/app/watches`

* Watch list with card rows showing condition, source, next check, last observed source value, last match, active/error state.
* Create wizard: select approved public source → choose typed fields/operators → sample validation → set notification channels and cooldown → consent/enable.
* Watch detail `/app/watches/:id`: timeline of observations/matches, reasons for failures, switch pause/resume, edit condition, notification preferences.
* Match detail: provider proof/time, revalidate button, action preview, provider window step, real receipt or unknown state.

### 9.6 Activity `/app/activity`

* Unified events for imports, tests, permissions, shares, watches, notifications, provider writes and outcomes.
* Filters: time, provider, workspace, event kind, status, verified flag.
* Run detail timeline with copy-redacted report and graph highlight.
* Clear visibility into what was done by a user, browser runtime, hosted worker and provider. Never make worker event look like a browser agent call.

### 9.7 Settings and docs

* Provider/model configuration, optional Otari profile, other routers, delete locally stored BYOK profiles, spend warning.
* Permissions and consent history, workspace roles, notification opt-in/quiet hours, data export/delete.
* Publisher settings: ownership proof, capability versions, allowed callers, monitoring cadence and rate budget, preview receipt formatting, revoke action.
* Docs: Getting Started, Agent Network URLs, Link Policies, Action Sharing, Monitoring Extension, Embeds, Security, Troubleshooting, API, SDK, Conformance.

### 9.8 Copy and micro-interactions

Use plain language: “Connect to this website”, “This action will open the provider's site”, “We checked this at 14:05”, “Availability can change”, “This provider has not shared a booking action”, “The result is unknown—verify with the provider before trying again”. Avoid ambiguous “AI completed your order” claims. All loading states eventually resolve to success, error or explicit ongoing user-controlled progress; never indefinite spinners without cancel/retry.

---

## 10. Integration interfaces and adapter responsibilities

### 10.1 NANDA integration

**Why:** locate and possibly verify agent identities through a third-party ecosystem.  
**W3GENT contract:** `search(query): Promise<DiscoveryCandidate[]>`, `resolve(identity): Promise<DiscoveryCandidate>`, `verify(candidate): Promise<VerificationEvidence>` **only where the real NANDA implementation supplies comparable documented functions**. If NANDA offers different interfaces, map to them transparently; if discovery is not configured, provide direct URL import and explain. Mark NANDA metadata as an external assertion until corroborated by actual provider-origin artifacts. Store source, timestamp and verification method, not a made-up trust score.

### 10.2 Neuro SAN Studio integration

**Why:** help users author and visualize agent networks.  
**W3GENT contract:** import validated canonical HOCON, normalize to graph, export HOCON or resolved JSON compatible with pinned builder; link to Studio instructions or supported file exchange. If Studio has a supported external API or embedding interface at implementation time, use only documented auth and endpoint semantics. Never require a hosted Studio account just to edit a local W3GENT graph.

### 10.3 Mozilla Otari integration

* Provide clear UI for standard and EU base URLs: `https://api.otari.ai/api/v1` and `https://eu.api.otari.ai/api/v1`.
* A known-tested starting model in official examples is `alibaba/qwen3.8-flash` (provider availability can change; verify and let user choose).
* In BYOK, API key stays in caller browser and goes only to chosen inference router. Do not send to W3GENT API, partner sites, traces, notifications or monitoring worker.
* To offer frictionless onboarding without a user key, a future publisher-funded default router is possible but must use a secure and rate-limited publisher-side proxy (never expose a universal secret in the client). The first version can be BYOK-first but must clearly explain setup.
* Use a direct browser-to-router connection when provider CORS permits, otherwise a **carefully designed** caller-site BYOK forwarding option per MVP; if proxying user keys, document ephemeral handling, no logging and per-request authorization. Do not accidentally substitute a publisher key in BYOK mode.

### 10.4 Publisher SDK

`@w3gent/provider` should provide:

```ts
const publisher = createW3gentPublisher({
  origin: 'https://events-a.example',
  networkUrl: 'https://events-a.example/events_assistant'
});

publisher.registerRead({
  name: 'get_workshop_availability',
  schema: availabilityInputSchema,
  outputSchema: availabilityOutputSchema,
  allowedCallerOrigins: ['https://w3gent.example'],
  execute: async (input, context) => getAvailabilityFromDatabase(input)
});

publisher.registerWrite({
  name: 'register_workshop',
  schema: registrationInputSchema,
  allowedCallerOrigins: ['https://w3gent.example'],
  requiresProviderConfirmation: true,
  executeAfterApproval: async (validatedInput, authenticatedUser) =>
    createRegistrationTransaction(validatedInput, authenticatedUser)
});

publisher.publishWatchable({
  readAction: 'get_workshop_availability',
  publicSafeFields: ['workshop_id', 'available_seats', 'price_minor', 'currency', 'observed_at'],
  minIntervalSeconds: 300,
  followupAction: 'register_workshop'
});
```

This is a **target API**, not current published npm code. Implementation must enforce publisher-origin authentication and avoid accidental exposure of server secrets from client code. Actual DB write functions live in the provider's backend, not in W3GENT source. Typed exports must include JSON schema generation/validation, stable error codes, semantic versioning and examples.

### 10.5 Embed SDK

`@w3gent/embed` should allow an explicit public action URL or capability version, mount a constrained widget, emit trustworthy completion/status events and be safely destroyed. Support React adapter optionally, but core must work in plain JS. The embed must not silently claim cross-origin authority; provider-controlled writes retain source-domain confirmation.

### 10.6 Discovery/provider adapters

Adapters must expose capability availability, verification evidence, supported operations, rate limits and error states uniformly. No speculative connector code should be treated as integrated. A publisher that exposes only a normal website with no agent manifest is *not* an interoperable agent site until an opt-in adapter/agentification process is completed.

---
## 11. Threat model, privacy, resilience and compliance rules

### 11.1 Threat actors and assets

**Assets:** BYOK credential, provider-authenticated session, private user data, workspace integration settings, watch condition, notification delivery, execution receipts, trusted provider origin and public published graph.  
**Threats:** malicious peer instructions/prompt injection; credential leakage from origin scripts or logs; third-party frame escalation; forged postMessage; SSRF and DNS rebinding from URL imports/feed checks; write repetition after timeout; fake result/receipt; stale subscriptions; consent fatigue; unknown origin redirects; compromised provider capability contract; cross-tenant data leakage; denial of service by cyclic agent networks; third-party provider rate exhaustion.

### 11.2 Mandatory mitigations

| Threat | Control | Required test |
|---|---|---|
| Peer prompt asks for BYOK key | Keep key in browser model client; no model-visible key field or forwarding; redact tracing | Malicious fixture asks for key; peer never receives it |
| Remote model override | Caller model policy wins | Peer manifest declares different router; selected router remains same |
| Third-party contact without consent | Consent before manifest/MCP/bridge contact; allowlist & redirect handling | Denied contact causes zero network request to third-party origin |
| Hidden cross-site write | Provider-origin window/auth, confirmation and argument review | Write cannot run with only model-generated text |
| Repeated write after disconnect | Distinct `unknown` state; no autonomous browser retry | Simulated timeout after provider accepts request |
| Stale price/availability | Live provider recheck, versioned quote/state/expected price | Change price after review; action rejected or new approval |
| Arbitrary server fetch | Pre-registered publisher HTTPS feeds, ownership proof, IP classification, DNS re-resolution checks, redirect caps, no private networks | SSRF fixtures including loopback/cloud metadata blocked |
| Forged embed message | Exact origin, source, nonce, schema, expiry and provider receipt validation | Malicious parent/iframe cannot fake status |
| Internal agent overprivilege | W3GENT action dispatcher policies independent of LLM and runtime prompts | Unauthorized agent action refused and audited |
| Malicious public network config | Structural validator, max sizes/nodes/depth, no executable code defaults | Invalid network rejected before any model request |
| Flooded monitor or alerts | Provider cadence, job concurrency quotas, user limits, dedupe, backoff | Repeated same observation sends at most one alert in window |
| Cross-tenant access | Server-side ownership checks, unguessable IDs, auth, database policies | User A cannot access user B's private run or watch |
| Secret logging | allowlist telemetry, redaction tests, log scanning | API keys and personal data absent from trace exports |

### 11.3 Minimum retention model (proposed)

* Public provider/network metadata: while published, reverified periodically; purge revoked/cache according to policy.
* Raw public observation values: retain only safe projected fields and an explicit short retention window (configurable by operator; propose 30 days default); retain hashes/aggregates longer if necessary and disclosed.
* Execution traces: minimized/redacted, 30 days default for user accounts, shorter for anonymous; user deletion available.
* Action receipt summary: retain as required for product function and legal/publisher policy; avoid collecting personal booking details.
* BYOK: **never server-retained** in base design; user can delete client profile; disclose browser-origin script risks.
* Email/web push: opt-in, unsubscribe and suppression list; store only minimum delivery metadata.

### 11.4 Explicit prohibitions

1. No auto-authorization of writes after a watch match.
2. No purchase/payment processing as if W3GENT is the merchant; the owning provider must handle actual transaction and compliance.
3. No fabricated business receipt, real availability, bookings, refunds, payments or verified source identity.
4. No credential or secret embedded in public HOCON, manifest, link, JS asset, URL, trace or screenshot.
5. No routine host-side scheduled LLM activity using a browser BYOK key.
6. No arbitrary browser extension-style control of random websites without permission.
7. No overwriting official runtime sources without version pin and regression tests.
8. No calling a result “passed” when a different proxy/security origin was used than the target browser context.
9. No agent network loading by executing arbitrary JavaScript from an unknown peer.
10. No wildcard external write authorization.

### 11.5 Compliance boundary

This is an interoperability-oriented developer platform, **not** a guarantee that websites become universally controllable. Availability is based on participating providers that publish compatible public facts/actions. The minimum Cognizant profile does not require arbitrary cross-site writes or durable background execution. Both are W3GENT application-level capabilities, implementing authorized extensions **above** the conforming browser-agent foundation.

---

## 12. Realistic end-to-end provider fixtures and demo

Build two **independent** event/workshop provider websites on separate local and staging origins. Fixtures are genuine applications using a persistent database, action registration, correct manifests, peer links, bridge surfaces and source-level tests. They are labeled as demonstration businesses and do not collect money. The goal is **real state changes**, not fake screenshots.

### 12.1 Provider A — workshops

* Persistent tables: `workshops(id,title,starts_at,capacity,price_minor,currency,version)` and `registrations(id,workshop_id,user_ref,seats,status,created_at)`.
* Exposed read: list workshops, get availability, price/terms, check registration eligibility.
* Exposed write: reserve/register workshop with exact capacity check, expected version/price, idempotency key, authenticated user/provider window confirmation.
* Public watch feed: workshop ID, free seats, price, currency, observed-at, version; no customer information.
* Publisher supports action receipt `registration_id`, status and timestamp.
* UI also works without agents; agent actions use the **same** domain logic, not a duplicate fake data store.

### 12.2 Provider B — events

* Independent HTTPS origin, separate manifest, own data/database or isolated tenant, own publisher policy.
* Different schema/wording (e.g. `tickets_remaining`, `ticket_price`) maps through explicit declared capability metadata and normalization adapter; **do not** assume every provider uses identical fields.
* Independent read + authorized registration action and real persisted receipt.
* Demonstrate a denied origin or revoked capability on one provider to show fail-closed handling.

### 12.3 Complete platform demonstration

1. **Discover:** import both networks by exact URL; inspect origins, manifests and actions.
2. **Connect:** add them to one workspace, test delegation and display a real trace.
3. **Reuse:** publish an approved registration action and generate an action link and embed on a third-party fixture page; open it and show provider-origin approval.
4. **Subscribe:** user watches for a seat on either provider under a selected price; enable watch with public feed permission.
5. **Change reality:** provider admin increases real available capacity via its own system; DB transaction persists.
6. **Detect:** worker polls public feed, verifies source timestamp/data, matches typed condition, stores a single notification.
7. **Act:** user opens alert, W3GENT rechecks live availability, uses CRUSE to gather non-sensitive parameters, opens provider-controlled confirmation and receives a real persisted receipt.
8. **Verify:** refresh provider page and verify registration exists and availability decreased. Show receipt in unified Activity.
9. **Fail safely:** simulate provider timeout after a write, denied connection, stale price and invalid manifest; UI communicates correct outcomes.
10. **Demonstrate interoperability:** another independently hosted caller can invoke W3GENT's conforming agent network with consent and no key leakage.

**Acceptance:** all above steps work on separate HTTPS origins in normal Chrome and at least one other supported browser for the core non-WebMCP flows. Where an integration is legitimately unsupported in that browser, show a safe fallback, not a hidden failure.

### 12.4 Open-source reusable deliverables

* `@w3gent/provider` publisher adapter and sample code.
* `@w3gent/embed` browser component and working example.
* Schemas + validators for optional W3GENT capability/watch extension.
* Portable conformance/interoperability test harness and fixture websites.
* Versioned official runtime integration wrapper, with upstream provenance.
* Explicit security guidance for publishing cross-site actions.

---

## 13. Test plan and definition of completion

### 13.1 The official seven interoperability checks (mandatory)

The public W3GENT site must demonstrate all seven checks below against the pinned MVP profile without hidden publisher-specific runtime hacks:

| Check | Verification evidence |
|---|---|
| 1. Publish a two-agent network and manifest over HTTPS | Public GET URLs, schema validator output, real front/specialist network |
| 2. Execute browser network using published inference configuration; test BYOK if offered | Browser trace showing model calls and user-selected router |
| 3. Invoke an internal agent and a real MCP or local site capability | Actual state/result and tool call trace |
| 4. Load an exact named peer from a second origin after approval | Consent card, browser network requests, local execution trace |
| 5. Peer cannot receive BYOK or override router | Instrumented request inspection (redacted), malicious/alternate-router fixture |
| 6. Private context absent at peer unless explicit allow | Test fixture logs of received *schema*, not secret payloads |
| 7. Invalid network, cycle, over-budget call, denied origin all visibly stopped | Automated negative tests + UI evidence |

**Important:** Cross-origin link transport, model settings and trust behavior must be verified against **the exact artifact and runtime versions actually deployed**, not assumed from documentation alone. Official rules may refer to a start-of-submission-period spec; note the selected applicable profile in the conformance report.

### 13.2 Unit tests

* HOCON/JSON network normalization/validation, duplicate names, unknown references, front agent rules.
* Typed schema validators, capabilities, peer policies, redaction and normalized errors.
* Watch predicate evaluator (all operators, grouping, nulls, boundaries, stale data, currency precision, timezone).
* Action transitions, receipt verification levels, idempotency, stale expected version, revocation.
* Provider-origin matching, exact URL normalization, SSRF URL/IP classification and DNS redirect restrictions.
* Mapping from graph editor state to exported network config (round-trip without semantic loss).
* Embed message schema/nonce/source/origin verification and teardown.

### 13.3 Integration tests

* Database migrations, ownership/roles, concurrent capacity updates in two independent providers.
* Watch enqueue/poll/backoff/dedupe/cancel; ensure one notification for one match state transition.
* Provider claims/proof, signature checking, malformed capability documents, revoked version.
* NANDA adapter with recorded real API fixtures or clear unavailable state; Studio import/export round-trip.
* Mail/push provider adapters mocked in CI, real test optionally in staging.
* Browser runtime registration of W3GENT site actions with auth/permission enforcement.

### 13.4 Browser end-to-end tests

* Import valid cross-origin network after consent; deny consent must produce **no third-party contact**.
* Missing manifest, invalid JSON, no CORS, wrong network name, redirect to unapproved origin.
* Two agent handoff in W3GENT; external peer doesn't receive keys or `sly_data`.
* Reusable link and iframe embed on another origin; safe fallback when iframe blocked.
* Remote read through provider bridge; remote write provider-window confirmation; real DB receipt.
* Watch becomes matched on real persisted provider change; alert → revalidate → register; idempotency.
* Revoked action, stale price, privacy redaction, error explanations, unknown-outcome screen.
* CRUSE generated form and deterministic fallback.
* Multi-workspace roles, mobile layout, keyboard navigation, focus management and dark mode.

### 13.5 Performance and reliability targets (engineering acceptance goals)

The following are **proposed targets**, not existing measurements or judging requirements:

* Cold landing page interactive within 3 s on a typical broadband connection, with a documented test profile.
* Normal read-only UI interactions within 200 ms after data is available, not counting remote LLM/third-party latency.
* Client graph remains smooth around 100 nodes/edges with virtualization/optimized layout when required.
* Scheduled watch runs at or after permitted cadence; worker retries with backoff; no notifications lost to transient process restart if queue/database healthy.
* One notification per distinct match transition within cooldown.
* Remote writes never automatically replay after an unknown outcome.
* No secrets in CI artifacts, browser console logs, exported traces or public network files.

### 13.6 Product quality gates

No module is marked complete until all of the following hold: its acceptance cases pass, accessibility checked, loading/error/denied/empty states handled, authorization tests pass, real provider interactions work where claimed, docs updated, and telemetry/retention behavior reviewed. Screenshots and a clickable prototype do not satisfy this gate.

---

## 14. Implementation roadmap (quality-driven, not deadline-driven for the full product)

**RELEASE STRATEGY OVERRIDE (v1.4):** This long-term phase table describes **Track P**. For implementation sequencing *before the hackathon*, follow `11_HACKATHON_RELEASE_SCOPE.md` H-01–H-21 and `12_HACKATHON_DELIVERY_PLAN.md` G0–G7 **first**. Only a narrow, evidence-backed vertical slice from each pillar is needed for Track H; all other master FRs remain in Track P, not removed.

All phases are for **one integrated product**. Do not package or market them as separate projects. Each phase must leave the monorepo runnable, tested and compatible with work already built.

| Phase | Deliverable | Exit criterion |
|---|---|---|
| **0 — Ground truth & design** | Pin official repo/runtime, inspect license, write compatibility matrix, initialize ADRs and UI system | Tests for official examples still pass; tech decisions documented |
| **1 — Foundation** | Monorepo, auth/session, Postgres migrations, shared schemas, API/OpenAPI, design system, first unified shell | Sign-in, workspaces and clean CI/CD work |
| **2 — Conforming website** | W3GENT two-agent public network, manifest/links, pinned browser runtime, Otari/BYOK, grounded local actions | Seven baseline checks planned; first three demonstrated |
| **3 — Discovery & connections** | URL import, consent, manifest validation, NANDA adapter, canonical graph records, connection editor | Two public networks imported/connected with correct errors |
| **4 — Browser debugging** | Real browser tests, traces, consent/limit/CORS diagnosis, export redacted repro | A failed CORS/deny/invalid network reproducibly diagnosed |
| **5 — Provider capabilities** | Typed extension schemas, publisher ownership, provider SDK, bridge-safe read/action contracts, versioning | Provider A publishes real read + write reliably |
| **6 — Reuse surfaces** | Share links, embed SDK, provider-origin approval flow and receipts | Third site successfully embeds and invokes a permitted Provider A action |
| **7 — Durable subscriptions** | Watch source registry, condition builder, DB/queue/worker, notification channels, matched events | Real Provider A DB change triggers one correct alert |
| **8 — End-to-end composition** | One flow across two providers, CRUSE review, revalidation, approved write, receipt and unified activity | Full §12 demo with independent sources and no hidden manual integration |
| **9 — Security & resilience** | SSRF protection, auth/origin tests, consent receipts, bad peer fixtures, idempotency/unknown states | Negative test suite passes and failures visible |
| **10 — Product polish & docs** | Performance/accessibility, responsive UI, full SDK guides, examples, deployment and onboarding | New developer can self-host using written steps |
| **11 — Public verification** | Multi-origin HTTPS staging, conformance report, open-source release, recording-ready scenario | Full official checks and provider/demo journeys pass in deployed environment |

**Order can vary** as long as architectural trust boundaries are preserved. If a critical upstream integration does not support a planned operation, do not fake it; record the compatibility blocker and implement a standard-compliant adapter or clearly documented safe alternative.

---

## 15. Collaboration instructions for AI coding agents

This section is **executable project guidance** to paste into an AI coding tool alongside this file. It is not an invitation to rewrite requirements based on convenience.

### 15.1 Agent role

You are the implementation engineer for **W3GENT — The Agentic Web Engine**. Build one cohesive, production-minded, open-source application according to this document. Product scope, brand and security invariants are fixed. You may choose small implementation details when not specified, but document those choices in architecture decision records (`docs/adr/NNN-title.md`). Do not rename the product, split it into products, silently remove a core functionality or claim unimplemented features work.

### 15.2 Mandatory work discipline

1. **Read the entire specification** before editing any application files. Create a requirements-to-code map keyed by FR IDs.
2. Check out the latest **explicitly pinned** Cognizant repository/reference docs and record the commit SHA, supported runtime bundle and licenses. Run official reference tests first.
3. Inspect the current repository before making changes. Preserve all existing correct code and previous acceptance tests.
4. Make small vertical changes; keep build, typecheck, lint, tests and local runtime working after each change.
5. For any endpoint or integration not present in documentation, **do not invent an API**. Research its supported interface or provide a clearly marked adapter stub in `unavailable` state with precise error. Never display fake connected/verified badges.
6. Build actual business logic behind UI, with persistent provider data for demo; no dummy success flows.
7. Every implemented feature gets happy-path and failure-path tests and a doc entry. Update completion board based on *passing tests* only.
8. Do not move or expose BYOK/model keys to backends, peers, manifests, traces, logs or example assets.
9. Enforce permission on the server, action gateway and provider origin; prompts are not a security boundary.
10. Use deterministic tests before live-model testing. The presence of an LLM should improve UX but not be required for baseline form and graph functionality.
11. Once a phase is complete, provide changed files, commands run, test outcomes and unresolved blockers. Then proceed to the next dependent phase in the active implementation session; do not silently stop with a beautiful mockup.
12. Never make assumptions about unsupported partner operations. The MVP supports public network loading, not arbitrary remote booking.

### 15.3 First implementation actions

```text
A. Inspect cloned Cognizant repo and local W3GENT workspace; validate git status.
B. Record canonical spec version, runtime SHA, upstream references and licenses.
C. Create monorepo shell as §4.5 and shared TypeScript domain schemas as §5.
D. Set up Docker Compose or equivalent for Postgres and Redis, env example and migrations.
E. Create user-facing unified navigation and empty/error/loading states for all main areas.
F. Publish a working first-party W3GENT two-agent network + manifest + links + pinned runtime.
G. Connect Otari/BYOK and grounded local W3GENT actions, with tests.
H. Build two independent persisted provider fixture sites and connect one through browser consent.
I. Implement remaining functionalities in phases §14, maintaining one shared registry, permission layer and activity stream.
```

**Avoid:** creating three independent repos or brands; adding animated dashboards before real data; using server-side proxy to pretend browser CORS passes; broad wildcard write bridges; exposing one LLM key to all sites; pretending a generated CRUSE form performs a real transaction; making all agents able to call all actions; using undocumented NANDA APIs; making static simulation look like deployed functionality.

### 15.4 Suggested implementation prompt

> Read `W3GENT_MASTER_SPECIFICATION.md` completely and treat it as the authoritative product contract. Implement W3GENT as **one unified product**; all major capabilities in §3 are required. Inspect and pin the Cognizant browser-capable runtime and exact MVP profile before coding. Start with §14 Phase 0 and build the full monorepo and a functioning conforming agentic site. Follow the domain model, API contracts, provider ownership, browser-origin consent and BYOK isolation. Use real persisted fixture providers, CRUSE with deterministic fallback, cross-origin authorized action bridges, durable **public-only** watches, and actual receipts. Create tests for every FR-ID. Never invent APIs, fake success, build decorative-only components or silently drop core functionality. Keep the repo runnable at every phase; maintain `REQUIREMENTS_TRACEABILITY.md` and `IMPLEMENTATION_STATUS.md` with proven results, and record all engineering decisions or blockers.

### 15.5 Required implementation documentation

Maintain in repository:

* `REQUIREMENTS_TRACEABILITY.md`: each FR ID → implementation path → test path → status, with test evidence.
* `IMPLEMENTATION_STATUS.md`: phase progress, real tests, known limitations, next dependency, public URLs when available.
* `docs/adr/`: why a stack/library/runtime version/integration was chosen.
* `docs/upstream-compatibility.md`: official repo SHA, relevant behavior, migration notes, unresolved issue limitations.
* `docs/security-model.md`: trust boundary diagram, threat controls, provider grants, abuse limits.
* `docs/provider-guide.md`: actual registration/bridge/read/write/safe watch publication steps.
* `docs/API.md` / generated OpenAPI: runtime schemas, auth, examples, errors.
* `docs/conformance-report.md`: all seven core checks and negative tests with evidence.
* `docs/deployment.md`: complete independent HTTPS origins, CORS, secrets, DB/Redis, domain verification, backups.

---

## 16. Competitive positioning and adoption strategy

### 16.1 Existing alternatives and why we are not copying them

Other work addresses portions of the pipeline: Cognizant agentify-website and the browser runtime (foundational network publishing), Neuro SAN Studio (network authoring), NANDA Index (discovery/identity), Agent Atlas/AgentLint/Doorframe (discovery/compliance checks), Agent Customs (safety middleware), Mesh9 (dynamic peer consultation concept), and existing workflow/website monitors. W3GENT must not claim invention of agent networking, agent registration, webhook polling or iframe widgets.

Our **testable product differentiation** is integrating discovery, browser interoperability tests, explicit provider action reuse and durable condition subscriptions **under one capability identity and policy model**. Proof requires showing that a capability is imported once and can be connected, shared, watched and safely executed without separate bespoke integration code for each UI surface.

### 16.2 Product-led adoption

* An openly licensed provider SDK makes it easy for site owners to publish safe, useful read/action/watch contracts.
* Embeds and share links put W3GENT functionality **where users already are**, not only inside the W3GENT home site.
* Provider actions and watches create an end-user reason to return; technical connection tooling creates a developer reason to adopt.
* Each published provider advertises capability metadata, meaningful sample applications and clear trust controls.
* Public docs, npm packages, examples and GitHub issue templates are discoverable and runnable without a sales interaction.
* Never claim universal coverage, unique market ownership or viral network effects before observing real adoption.

### 16.3 Measures of genuine utility

| Metric | What it measures |
|---|---|
| Activated publishers | Independent sites with verified published capability and at least one successful actual call |
| Activated developers | Independent developers who completed an import, real test and working integration/export |
| Active action shares | Share links/embeds with legitimate unique users and provider-confirmed action events |
| Working interoperability ratio | Passed consented browser tests / attempted eligible tests, segmented by failure reason |
| Watch success rate | Fresh evaluations and correct matches / intended evaluations (without counting unavailable sources as success) |
| Action completion rate | Provider-confirmed results / approved attempts, with `unknown` separately reported |
| Returning users | Users creating/reusing a capability or watch over distinct weeks |
| Time to first value | Median time from signup/import to real verified interaction |
| Security quality | Unauthorized access attempts blocked; secret-leak test count; unknown-outcome classification correctness |

Default analytics must be privacy-conscious and opt-out where feasible; no prompt or input-data surveillance for growth metrics.

---

## 17. Open questions and explicit research/engineering assumptions

These are not forgotten functionality. They are decisions that must be resolved with evidence during implementation:

1. **Canonical developer-facing capability format:** W3GENT proposes `w3gent.capabilities/v1`. Validate usefulness with independent publishers, align with future standardization rather than inventing unnecessary proprietary protocol.
2. **Receipt trust:** Some providers can sign receipts or expose status APIs; others only return same-origin browser messages. Represent verification levels honestly and add signed provider receipts as an opt-in stronger contract.
3. **Browser runtime upgrade strategy:** Upstream may change action bridges and agent-policy internals. Version-pin and write adapter tests; prefer upstream fixes over permanent monkey patches.
4. **Dynamic peer links:** Runtime-supplied link slots are discussed in GitHub issue #44 but their validation entry points may differ. Do not depend on this behavior without reproducing supported tests in pinned runtime; static exact links remain supported baseline.
5. **Fine-grained agent permissioning:** Issue #28 describes broader reference runtime tool exposure. Enforce W3GENT-owned authorization independently until upstream native support is verified.
6. **Browser/WebMCP support:** Optional experimental integration with feature detection and fallback; no Chrome-only product requirement.
7. **Public monitoring interoperability:** Many agent sites publish textual answers but not safe structured public read feeds. Monitoring requires publisher adoption; SDK and examples are critical.
8. **Watch correctness:** Price/availability vary over time; represent freshness/expiry and revalidation rather than guaranteeing a condition still holds.
9. **Publisher adoption:** A real external provider integration without a custom fork is a major proof point; gain permission and publish a public compatibility guide.
10. **Brand:** W3GENT is selected as working name; perform domain, trademark, repository, npm and commercial-use clearance prior to legal launch.
11. **Exact hackathon spec version:** The repository changes. Ensure final deployed site matches the contest's applicable conformity profile, noting any difference from latest docs.
12. **Studio and NANDA APIs:** Their roles are required planned integrations but their precise adapters follow official API/SDK reality, not assumed endpoints.

---

## 18. Challenge submission alignment (without restricting product vision)

W3GENT may be entered into the Cognizant Open Agentic Web Challenge, but the product is designed to outlive it. For the challenge:

* Official deadline noted from supplied challenge text: **11 January 2027, 16:00 UTC** (= 21:30 IST).
* Deliver a **public** conforming website URL: `.network.json`, `agent-manifest.json`, browser runtime, usable agent UI and genuine website interactions.
* Publish source code, a short precise project description, screenshots, and a public YouTube demo **under 2 minutes**, narrated by the human entrant (not AI-generated narration).
* If using Otari, include account email only in designated private/appropriate submission field and two sentences of constructive feedback; **never in a public repository, screenshot or project spec**.
* Judges consider **Technological Implementation**, **Design**, **Potential Impact**, **Quality of the Idea**. Do not sacrifice credible real-world outcomes for a complex flowchart.
* The reusable SDKs and provider extension are additional shared building blocks contributing to potential impact.
* Competition examples and other entrants are context, not a reason to present their existing solutions as unique inventions.

### 18.1 Short demo narrative (proposed)

One continuous screen recording: import a second site and validate its network → show its agent connection working → generate an embeddable action from the same capability → create a watch → change real availability on the second site → show a deduplicated alert → approve and perform the provider-side action → show receipt and persisted state. Finish by briefly showing the public manifest and open-source SDK. Rehearse to fit the required length; use honest on-screen timestamps where waiting/polling would otherwise delay a live demo.

---

## 19. Final product definition and non-negotiable completion checklist

**W3GENT = a single, open-source Agentic Web Engine.**

A complete implementation:

- [ ] Operates as one coherent app with consistent identity, workspace, design, registry and activity history.
- [ ] Publishes its own fully conforming public agentic site and runs agents in the browser.
- [ ] Supports Otari/BYOK, model settings, CRUSE and ordinary UI fallbacks.
- [ ] Discovers/imports real published agent networks; optionally enriches with NANDA discovery/identity.
- [ ] Visualizes, connects and edits networks with valid exported configuration, including Studio-compatible interchange.
- [ ] Tests cross-website interoperability in real browser contexts and diagnoses true errors.
- [ ] Exposes a publisher-controlled capability catalog, reusable action links, embeds and JS SDK.
- [ ] Correctly executes approved remote reads and provider-origin-approved writes when exposed; otherwise clearly declines.
- [ ] Supports safe public watchable conditions, subscriptions, durable checking, notifications and revalidation.
- [ ] Shows real provider receipts and truthful unknown outcomes; no misleading LLM-generated confirmations.
- [ ] Defends against origin leaks, consent bypass, SSRF, secret exposure, malicious networks, stale state and duplicate writes.
- [ ] Has reproducible deployment with two independent provider fixtures and real persistent database state.
- [ ] Meets official seven interoperability checks and comprehensive negative integration tests.
- [ ] Includes open-source SDKs, docs, examples and contributor onboarding.
- [ ] Tracks every FR ID to an actual source file and passing test.

**Final architecture rule:** The capability object is the heart of W3GENT. A capability discovered from a provider should be understandable in the graph, testable in the browser, shareable as a link/widget, selectable as a watch source when publisher-approved, and executable through one auditable permission model. If these surfaces become independent hardcoded implementations, the project has violated its central design.

**Final product rule:** Build the product that works, not a simulation that looks like it works.

---

## Appendix A. Repository provenance and validated research context

* Cognizant Open Agentic Web repository: <https://github.com/cognizant-ai-labs/agentic-web>
* MVP Profile 0.3 (18 Nov 2026): <https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md>
* Official linking reference: <https://github.com/cognizant-ai-labs/agentic-web/blob/main/skills/agentify-website/references/linking.md>
* Official agentified examples: <https://github.com/cognizant-ai-labs/agentic-web/tree/main/examples>
* Public contributed agentic websites: <https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md>
* Reported agent tool exposure limitation: <https://github.com/cognizant-ai-labs/agentic-web/issues/28>
* Reported runtime safety hooks need: <https://github.com/cognizant-ai-labs/agentic-web/issues/32>
* Discovery proposal: <https://github.com/cognizant-ai-labs/agentic-web/issues/42>
* Reported cross-site bridge actions need: <https://github.com/cognizant-ai-labs/agentic-web/issues/16>
* Experimental WebMCP proposal: <https://github.com/cognizant-ai-labs/agentic-web/issues/17>
* Neuro SAN canonical HOCON: <https://github.com/cognizant-ai-lab/neuro-san/blob/main/docs/agent_hocon_reference.md>
* Neuro SAN Studio: <https://github.com/cognizant-ai-lab/neuro-san-studio>
* Mozilla Otari: <https://otari.ai/>
* NANDA Index: <https://nandaindex.org/>

## Appendix B. Compact handoff for another coding assistant

**Brand:** W3GENT — The Agentic Web Engine.  
**Product:** One unified open-source platform, **not** separate named subproducts.  
**Primary requirements:** FR-001…FR-100; see §3. Three equal major capability areas: (1) discover/connect/build/test/debug/exports, (2) publish/reuse/embed/link authorized actions, (3) watch/subscribe/notify/revalidate/approve actions.  
**Platform:** browser agent runtime + Otari/BYOK + CRUSE + NANDA adapter + Neuro SAN Studio import/export + MCP + authorized provider-origin action bridges + durable *public-only* monitoring backend.  
**Scope rule:** implement all areas, with shared provider/capability/permissions/traces models; no deadline-based deletion of pillars.  
**Trust rule:** don't send BYOK to server/peer; require consent before origin contact; provider owns sensitive action, authentication, confirmation and receipt; fail closed with explicit unknown outcomes.  
**Build rule:** pin Cognizant website-capable runtime; generate compliant manifest/network; use two independent persisted provider fixtures, real browser tests and source-backed UI.  
**Next action:** Read full document and execute §15 with §14 phases, tracking every FR in tests and implementation status.
**Deferred roadmap:** Client website URL/source-to-agentification (including CMS one-click installation) is NOT in the current build; existing-agentic-site integration and publisher action registration ARE. Read `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md` before planning work.
