# W3GENT — Track P Continuation After the Hackathon

**Decision:** Track H is a **working release of W3GENT**, not a disposable prototype. Track P continues its exact product, identity, contracts, code and open-source community. The full SaaS remains the long-term goal after the hackathon, irrespective of awards.

## Keep from Track H

- First-party published manifest and network, in-browser runtime and grounded W3GENT agents.
- Signed, permission-checked provider/network identity and origin policy.
- Validated import, consent, diagnostics and trace data.
- One independently published capability and embeddable/shareable UI with provider-origin actions and true receipts.
- Persistent public watches, background worker, deduped events, notifications and action eligibility flow.
- Provider A/B fixture sites and contract test suite as regression harness.
- Shared navigation, docs, test evidence and public adoption/integration guide.

**Never throw these away to rebuild a new SaaS.** Refactor safely with migrations, type contracts and regression tests. Mark the hackathon commit/release with a Git tag and keep its public service stable through judging.

## Expand to complete product by capability area

| Area | Track H minimum | Track P expansion |
|---|---|---|
| Discovery & connection | Exact published URLs and two independent peers | Rich discovery sources (including verified NANDA adapter), saved searches, trust/provenance labels, portfolio of networks |
| Network graph/studio | Readable graph, tested edges, limited edit/export | Full authoring, validation, diff/replay, import/export round trips with Neuro SAN Studio |
| Tests/observability | Real browser trace and principal negative cases | Replay/snapshots, integration reports, model/cost telemetry, CI/provider compatibility testing |
| Capability publishing | One approved read/action component | Generic SDK adapters, versioning, revocation, governance, share links, embeds, lifecycle and docs |
| Monitoring | One typed public condition and durable notifications | Combined conditions, event source integrations, channels, scheduling, scaling, historical analytics |
| Action execution | Provider-origin, explicit approval, real receipt | Rich policies, transactions/unknown outcomes, multi-step workflows, retries restricted by idempotency |
| Security/operations | Safe demonstration and tested boundaries | Hardened RBAC/workspaces, retention, compliance, abuse controls, observability and reliability SLOs |
| AI runtime | Bounded context and essential tracing | Optional scoped memory, grounded retrieval, provider-specific caching, evaluators, optimized routing |
| Adoption | Runnable demo and concise provider guide | Useful self-service onboarding, public documentation, release/version strategy and community contributions |

## Suggested sequence after submission (not a mandatory date promise)

1. Publish a clear public roadmap and collect feedback from actual developer users: which part of importing, testing, embedding or watching provides sustained value?
2. Harden reliability/security of existing Track H flows; add repeatable integration tests for more independent agentic websites.
3. Broaden network composition/graph builder and provider SDK before adding many disconnected screens.
4. Expand watch/notification scale and supported provider actions while maintaining owner-origin execution.
5. Add full tenancy, durable workspaces, self-service docs, model/context optimization and third-party ecosystem adapters.
6. Release the product iteratively to real users. Use retention, integration completions and successful tasks as early signals; monetization is secondary to adoption.

## Tracking conventions

- Master FR IDs remain the long-term requirements source. Tag each as `H-complete`, `H-partial/P-remaining` or `P-only`, with test evidence in `REQUIREMENTS_TRACEABILITY.md`.
- Never equate **hackathon-ready** with **FR-complete**. Track H gate completion is independently recorded in `TRACK_H_STATUS.md`.
- After submitting, migrate unfinished `H-P1` items into the appropriate Track P stage. Retain a link to the original design rationale and acceptance evidence.
- Scope change to automatic client website conversion requires a new founder decision; it remains future, governed by `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`.

## Completion definitions

**Track H done:** Conformance, public site and connected end-to-end user journey are tested and submitted; no false claims; all required submission materials exist.

**Track P done:** Full master specification FR coverage plus production-level acceptance and adoption-ready developer experience are verified. No target award or deadline automatically marks the SaaS complete.

**One-line internal rule:** Win or lose, the hackathon leaves us with the first real W3GENT release—not leftover code and a new project to start over.
