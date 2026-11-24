# W3GENT — Implementation backlog and dependency gates

This is an **execution plan**, not independent product milestones. **v1.4 priority:** Until the hackathon submission, implement **Track H** H-01–H-21 and gates G0–G7 (see `10`–`13`) before any nonessential Track P work. All stages A–E below remain the **full Track P backlog**, but only relevant slices are H prerequisites. Every task lives in the same monorepo, shared design system, permission layer, capability registry and trace model. Requirements trace to FR IDs in the master spec. Do not mark completion from code existence alone: provide commands, results and public/browser evidence.

## Ground rules for every ticket

**Frozen current-scope boundary (20 November 2026):** The backlog covers W3GENT as a conforming first-party agentic website, discovery/connection/testing of already-agentic sites, publisher-authorized reusable capabilities, and monitoring/approved actions. Automatic client-site URL-to-agentification, source crawling as an agent builder, CMS installation and client-site deployment are **deferred**. Do not open implementation tasks for them or count them in release completeness. See `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`.


1. Inputs: affected FR IDs, existing code/tests, upstream version and trust boundary.
2. Deliver: user-visible functionality, source, typed contracts, error/denied/loading states, docs and tests.
3. Verify: typecheck/lint/unit/API tests, actual browser smoke, negative case and no-secret check.
4. Record: `REQUIREMENTS_TRACEABILITY.md` with status `not_started | in_progress | blocked | implemented | verified`, and exact evidence; `IMPLEMENTATION_STATUS.md`; one ADR for a nontrivial design decision.
5. Preserve: working features and regression suite.

## Track H — dependency-ordered hackathon delivery (highest current priority)

1. **H0 Pin baseline + first-party agentic website** (`H-01`–`H-05`, `H-15`, `H-17`, `H-18`; A01, A02, A05 narrow subset): historical spec, public network/manifest/runtime, real W3GENT agents and own actions, accessible inference. **Gate G0.**
2. **H1 Independent providers & consented peer** (`H-06`, `H-07`, `H-09`; B01, E01 slices): two independent HTTPS providers, real persisted data, safe action and browser peer loading. **Gate G1.**
3. **H2 Discovery/visual inspect/trace** (`H-07`–`H-09`, `H-14`; B01, B03, B04 slices): direct-URL import, real graph and diagnostics. **Gate G2.**
4. **H3 Capability reuse + durable watch base** (`H-10`–`H-12`; C01–C04 and D01–D03 narrow slices): one approved reusable embed/link, one public watched condition and worker persistence. **Gate G3.**
5. **H4 Notification → owner approval → real receipt** (`H-12`, `H-13`, `H-15`; C03, D04, E02 slices). **Gate G4.**
6. **H5 Security + conformance + unified polish** (`H-14`–`H-19`, `H-21`; E03 slice) with clean-browser testing; safe judge path. **Gate G5.**
7. **H6/H7 Submission and stable judged release** (`H-16`, `H-18`, `H-20`, `H-21`; E04 slice) public repo, screenshots, video, description, submission and uptime. **G6–G7.**

**Track H does not require full auth/workspaces, generic NANDA search, Studio import/export, every context/memory/caching feature, enterprise SDK and advanced graph editing before submission.** Build the minimum secure instance needed by H. The A–E stages following this section still define full Track P. Never infer that optional P-only work can block an otherwise compliant H release.

## Stage A — Foundation & official profile

**A01 Repo foundation.** Separate W3GENT working repo (preserve official cloned repo); TypeScript monorepo, reproducible package manager lockfile, CI, lint, tests, format, local environment, service health. Acceptance: clean clone can start with documented commands and CI passes without a real provider key.

**A02 Original spec/runtime pinning.** Verify submission-start historical **MVP Profile 0.2 (6 Nov 2026), candidate repo revision `fd872b9221aeb8ff762b75a5badbf84b23c133cc`** against repo history and any official clarification; separately read newer Profile 0.3; pin Git commit and skill runtime hash, licenses, model/tool constraints. Record documented limitations of bridge and CORS. Acceptance: `docs/upstream-compatibility.md` lists exact SHA, source paths and a smoke-test command.

**A03 Identity/workspaces/permissions.** Sessions, signed-in user, role-aware workspace membership, server-side checks on every write, consistent object ownership. Acceptance: user B cannot read/update user A's private resources even with guessed UUID; all write APIs deny unauthenticated requests.

**A04 Canonical registry.** Database migrations for Provider, AgentNetwork, AgentNode, Connection, Capability, ArtifactVersion, TraceRun. Unique exact network URL, version pinning and ownership. Acceptance: imported artifacts create linked canonical records; duplicates do not split identities.

**A05 W3GENT itself conforms — RELEASE-BLOCKING FOUNDATION.** Implement W3GENT as a real public agentic website, **not a dashboard or generated-site-only tool**: HTTPS manifest/links/resolved multi-agent network, correct `front_man`, website-enabled browser runtime, actual browser LLM execution, meaningful specialist delegation, **at least two working first-party registered actions sharing actual W3GENT application state**, consented peer call, Otari/default or BYOK inference, CRUSE and deterministic review. Evidence: FP-01–FP-10 in `07_FIRST_PARTY_AGENTIC_WEBSITE_REQUIREMENTS.md` and OAW-01–07; reject simulated receipts, invented traces or fake successful badge.

**A06 Shared AI execution semantics (FR-081–100; contract 08).** Before extending the agent UX, implement a typed `InvocationContext`, model capability registry, token/step/time budgeter, bounded M1 conversation state, persistent typed M2 task state, tool/run lifecycle, privacy-safe traces and explicit router/peer context rules. Acceptance: deterministic AI-01, AI-02, AI-05, AI-07, AI-13, AI-16, AI-19 tests demonstrate bounded and isolated execution. No claimed cache savings without provider evidence.

## Stage B — Discovery, connection, graph and diagnostics

**B01 Direct URL import (FR-001–003, 008).** Accept exact peer-network URL, resolve site base, request consent BEFORE third-party contact, fetch public manifest+network in browser, validate exact name and declared reference. Acceptance: valid loads; 404, CORS, invalid manifest, wrong network name and refused consent produce distinct failures.

**B02 Optional discovery (FR-004–007).** Source adapters: direct URL always; curated catalog; real NANDA API if available; provenance/identity labels. No invented verified badges. Acceptance: discovery works when NANDA unavailable; results labeled declared/tested/verified correctly.

**B03 Network graph authoring (FR-010–016).** Visual types for agent, peer, tool, MCP, capability, watch; sync panel to source document; validate relationships; diff permission changes; export conforms to HOCON/JSON profile. Acceptance: editing links changes generated artifacts; unsupported constructs are explicitly preserved or warned about; exported package loads in reference runtime.

**B04 Real browser tests (FR-020–028).** Traces, consent, model/tool calls, CORS/bridge/MCP reachability, redacted replays, deterministic scripted model. Acceptance: a cross-origin failure is reproducible in real browser context and exported report explains the origin and exact failing step; server fetch is never represented as proof of browser CORS.

## Stage C — Provider-owned capability reuse

**C01 Capability extension + registry (FR-030, 031, 040).** Implement optional, versioned publisher contract; schema validate; explicit publisher origin verification and provenance. Acceptance: unsigned arbitrary capability document cannot claim ownership of another provider; unknown extension becomes non-executable.

**C02 Provider SDK.** Typed JS/TS helpers to publish metadata, register a safe read and provider-owned write; exact origin allowlists and effect schema. Acceptance: sample provider can adopt SDK without W3GENT app changes; examples include both successful and declined actions.

**C03 Secure bridge and receipts (FR-032, 037, 038).** Read via approved bridge/MCP; sensitive write via owning-origin window/auth/confirmation, not caller-origin handler. Receipt has provider identity, action ID, result status and timestamps. Acceptance: confirm changes real provider database; cancel leaves state unchanged; unknown state cannot be auto-retried.

**C04 Links, embeds and W3GENT UI (FR-033–036, 039).** Share link and isolated iframe fallback; editable safe CRUSE/JSON-Schema form; revoke/expiry support; strict postMessage origin+nonce. Acceptance: a third unrelated site can embed provider capability and receive a verified result with no secret transfer; revoked embed fails closed.

## Stage D — Durable watch/condition workflow

**D01 Public source contract (FR-050, 054).** Sources explicitly publisher-approved, narrow typed public fields, rate limits, observed timestamp. Acceptance: background worker rejects private/auth-only endpoints and does not require BYOK or browser localStorage.

**D02 Condition builder (FR-051, 052).** Validate field/operator/type compatibility and AND/OR; preview against a real safe source; create/pause/resume/delete. Acceptance: invalid field/operator fails with actionable message; preview cannot directly change provider data.

**D03 Durable worker (FR-053, 055).** Idempotent queue, due watches, source-level polling, backoff, deduped match edges and source-time. Acceptance: persistent source change triggers exactly one alert within configured cadence; restart does not create duplicate notifications.

**D04 Notifications + follow-up (FR-056–058).** In-app always; email/push only if consented; evidence, freshness, provider, action eligibility, reconfirmation. Acceptance: stale condition sends user back to watch; fresh match opens explicit provider-controlled action and records receipt.

**D05 Context and opt-in memory enhancements (FR-083–089).** Add history compaction, user-approved preference memory with deletion, safe public retrieval, artifact/cache invalidation and explicit model-provider prompt cache capability detection. Acceptance: AI-03–AI-11, AI-15 and AI-17 pass. Caching gracefully reports unknown/unsupported when a provider emits no counters; persistent memories never leak between workspaces or into peers.

## Stage E — Integrated product and production hardening

**E01 Two independent provider sites.** Separate HTTPS origins and separate databases/tenants (at least data isolation). Expose actual persisted availability and registered provider actions, each with real provenance. Acceptance: one publisher may revoke its action without W3GENT deploying new code.

**E02 One unified experience.** Shared activity timeline, search, navigation and capability identities across connect, embed and watch flows. Acceptance: a provider imported once appears consistently everywhere, not as three copies.

**E03 Security/reliability/observability.** SSRF/DNS rebinding defense for any backend URL fetch, redirect origin consent, key isolation, role authorization, trace redaction, rate policy, threat tests, accessible dialogs. Acceptance: matrix in `06_RELEASE_ACCEPTANCE_MATRIX.md` passes.

**E04 Documentation/SDK/public release.** README, reproducible deployment, provider guide, SDK examples, changelog, upstream version/license attribution, public URLs, real-browser conformance report and honest limitations. Acceptance: a fresh contributor can reproduce test suite and provider integration from README.

## Track H hackathon completion is a SEPARATE release milestone

Pass H-01–H-21 + HA-01–HA-18 with public URL, actual browser, two independent provider sites, no fake success and all submission materials, as defined in `11`–`13`. **Do not wait for every Stage A–E item** to mark hackathon release ready. **Do not** mark unfinished Track P FRs as done because Track H passes.

## Definition of product completion

1. Every FR ID from master has a test and evidence, or is explicitly documented as blocked with a grounded upstream limitation (blocked is NOT complete).
2. All three functionality groups have independent, real working user paths AND a combined path.
3. W3GENT passes the seven official MVP interoperability checks and its own cross-site-action/watch/embeds security checks.
4. AI runtime, scoped memory and context controls pass the AI-01–AI-20 matrix; real provider metrics are not invented.
5. No real API key or private context leaks into a peer, backend worker, URL, manifest, logs, traces, generated embeds or source control.
6. All user-visible failures are accurate. Browser source execution is real, provider receipts are actual persisted outcomes, monitoring survives page close.
