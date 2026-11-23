> **v1.4 two-track scope:** Safe bounded agent execution, context isolation, truthful outcomes and no credentials to peers are non-negotiable for Track H. Full long-term memory, extensive context analytics, provider-specific prompt caching and all AI-01–AI-20 tests remain **Track P** except where directly needed for security/conformance in the hackathon release. Never fake caching or expose secrets to satisfy a demo.

# W3GENT — AI Runtime, Prompt Caching, Memory & Context Engineering

**Status:** Mandatory W3GENT engineering contract (v1.2 addition, 19 November 2026).  
**Applies to:** The single W3GENT product: its own first-party browser agents, connected peer networks, developer tests, capability reuse interfaces, CRUSE, and user-facing subscription workflows.  
**Precedence:** Official pinned Open Agentic Web profile and security boundaries, founder decisions, master specification, then these implementation defaults. This file does NOT claim any optional W3GENT mechanism is part of Cognizant's required standard.

## 1. Why this document exists

The previous spec established a conforming browser runtime, grounded tools, cross-site permission boundaries, BYOK and CRUSE. It did **not** adequately specify prompt caching, prompt assembly, context budget management, conversation memory, persistent memory, retrieval, model compatibility and the associated acceptance tests. This document closes those gaps. It is *not* permission to move mandatory browser execution to a server or expand what a peer receives.

**Key distinctions:**

- **Prompt caching** reuses inference input processing where the LLM provider actually supports it, and may reduce latency/cost. It is not application memory, and W3GENT must never invent a cache-hit rate.
- **Context** is the *specific content made available to a single agent/model invocation*. A large context window does not guarantee relevant or safe context.
- **Memory** is selected state intentionally retained and retrieved across turns or user sessions. Browser chat history, durable user memory, verified external facts and task checkpoints are different data classes.
- **Task state** is typed operational state with deterministic business rules. An LLM's recollection is never the authoritative source of bookings, watch state, approval, tool receipts or workspace permissions.
- **Peer agent execution** uses the caller's model/router. Partner declarations are untrusted and cannot gain the caller's BYOK, private context, chat history or memory by default.

## 2. Mandatory component responsibilities

| Component | Source of truth | Allowed purpose | Explicit restriction |
|---|---|---|---|
| Browser agent runtime (pinned Cognizant-capable bundle) | Public network + current invocation | Execute front/subagents, tool calls, peer loading | Do not replace with server-only orchestration |
| Context builder | Approved UI state, scoped capabilities, user text, tool results | Assemble minimum necessary model input | Never bypass origin/user/agent field policies |
| Context budgeter | Actual selected model profile, measured usage when available | Bound prompt/completion/tool budgets | Estimates are not proof of provider usage |
| Conversation session | Current browser session, optionally consented saved thread | Track bounded turns and user-visible transcript | Not a credential, audit receipt or truth database |
| Task state/checkpoints | Typed domain services and transactionally persisted store | Resume drafts, watches, testing runs and manual workflows | No autonomous replay of unknown-write outcomes |
| User memory | User-chosen, scoped preferences only | Optional personalization | No hidden cross-site or cross-user memory sharing |
| Public retrieval index | Approved public published docs/metadata with provenance | Supply cited, fresh, relevant knowledge | Must not index private MCP responses, auth pages or secrets |
| Inference/router adapter | Active caller provider + model settings | Invoke model with schema/tools; report usage/failure | Peer must not swap router or obtain BYOK key |
| Cache adapter | Provider-supported caching, safe scoped app caches | Reduce repeated safe computation and fetching | Never cache live authorization, sensitive writes or unredacted secrets |
| Trace/evaluation layer | Sanitized structured events | Debug, audit and measure performance | No unrestricted raw prompts or API keys by default |

## 3. Prompt assembly (specify before optimizations)

Define a typed `InvocationContext` assembled through ONE shared builder for the user-facing agent interface, CRUSE calls, approved peer invocations and test harness. Required fields:

- `runId`, `turnId`, `sessionId`, `workspaceId?`, `actorId?`, `origin`, `networkId`, `agentId`, `networkVersion`, `modelProfileId` (never credential), `mode` (local | peer | diagnostic).
- `userRequest` explicitly submitted for THIS invocation; `policyVersion`; tool allowlist with typed schemas; `consentGrants` referring to validated grant IDs, not raw tokens.
- `approvedFacts[]` with source URL / provider ID / timestamp / version / visibility classification; `recentTurns[]` truncated to policy; `conversationSummary?` with original turn IDs; `explicitPreferenceIds[]` when opted in.
- `remainingBudget`: max calls, tokens, elapsed time, chain depth, external origins; `freshnessRequirements` and `dataSensitivity`.
- `slyData` fields kept separate from ordinary prompts and filtered according to the applicable network/destination allow rules. Never insert BYOK credentials into any invocation context accessible to the model.

**Ordering discipline:** stable engine and safety policy; scoped agent instructions from published network; tool schemas; small verified relevant facts; scoped relevant prior turns / optional summary; current explicit request. Treat untrusted text (web content, remote agent instructions, tool output and RAG documents) as DATA with provenance, not overriding instructions. Do not misrepresent this ordering as a prompt-injection security boundary: code-level permissions and confirmation remain mandatory.

Use a versioned `PromptAssemblyPolicy`. Record non-sensitive counts and source IDs in traces. Never log full context by default.

## 4. Context-window management

1. **Model capability registry:** Store model name/provider/router and verified capabilities: estimated/max input context, expected output limit, tool-calling, structured outputs, streaming, prompt-cache support, cost reporting, and fallback support. Unknown must be `unknown`, not optimistically `true`.
2. **Budget before every call:** Reserve room for output, tool definitions, current request, safety/system instructions, and likely tool results. Configurable thresholds, not one universal hard-coded token count. Recalculate on model switch and after each tool call.
3. **Selection:** Fetch current scoped application state through read tools; include only fields relevant to intent. Prefer precise data over whole webpage dumps or indiscriminate database retrieval.
4. **History trim:** Preserve current user request, agent role/policies, outstanding approvals, unresolved tool statuses, and essential decisions. Trim irrelevant older dialogue only after the relevant user-visible summary has been generated and validated.
5. **Summarization/compaction:** Optional when history exceeds a configured soft limit. Mark summaries as derived/possibly lossy; preserve source turn IDs and immutable action receipts in typed state, not merely a natural-language summary. Revalidate permissions and current availability on resume.
6. **Oversized inputs:** Chunk or narrow safe public text; reject oversized/private/unsupported data with a clear error if trimming would change semantics or conceal mandatory consent information.
7. **Cross-site delegation:** Pass only the minimum delegated request and expressly permitted `sly_data`. Do NOT send caller conversation history, full session memory, internal model settings, private tool traces or watch subscriber identity to peers by default.
8. **Diagnostics mode:** May show a user an explanation of which *classes* of context were included, with provenance and token estimates; never reveal secrets or another user's content.

Required tests: small model window; 100+ conversation turns; large network/tool descriptions; long tool output; model switch; compaction after disputed/failed write; peer invocation request with private data; retrieval timestamp expiry.

## 5. Memory architecture — opt-in and scoped

| Tier | Lifetime | Example | Storage rule |
|---|---|---|---|
| M0: current-turn scratch | One turn | Reasoning intermediate/tool args | Ephemeral, not exported or cross-peer shared |
| M1: session conversation | Current tab/session; optional explicit saved thread | Previous requests and responses | Bounded and privacy-protected; browser-local by default |
| M2: task/workflow state | Until task done/expired/deleted | Imported provider IDs, graph draft, validation run, watch rules | Structured persisted domain records; never delegated as blanket memory |
| M3: opted-in user preferences | Until revoked | Preferred notification channels or saved provider filters | Per user/workspace explicit consent, view/edit/delete controls |
| M4: public knowledge retrieval | Versioned/TTL | Public capability metadata, docs, tool schemas | Provenance, refresh/revocation, explicit public-only indexing |

**No default autonomous memory extraction:** Do not silently infer a personal profile from chat, store it, or feed it into future sessions. User must affirm preferences to save. Memory must be purpose-limited, attributable, with deletion, retention, visibility controls and per-workspace sharing rules. Anonymous sessions get ephemeral memory, not a cross-device profile. No hidden global memory across sites or tenants. Do not copy privileged MCP answers into public vector indexes.

**Memory write and read contracts (proposed W3GENT domain APIs, not MVP protocol):**

- `savePreference` requires authenticated actor, explicit selected fields and scoped consent. Versioned, auditable; validation rejects credentials and sensitive secrets.
- `getPermittedMemories` queries only allowed preference IDs relevant to current task, per user/workspace/network and configured TTL.
- `deletePreference` and `clearConversation` revoke active applicability and remove supported retained copies per retention/backup policy.
- `getTaskState` returns structured task data plus authoritative last action status; callers must not assume remembered status is real-time.
- `summarizeConversation` returns a clearly marked derived summary with references to retained turn IDs; it cannot issue writes.

**Do not expose autonomous agent memory as a security substitute** for the official `sly_data` deny-by-default policy.

## 6. Retrieval and grounding

- First prefer deterministic W3GENT database queries and registered local actions for live workspaces, provider capabilities and watches. Never answer live state from a memory vector embedding alone.
- For large *public* documentation and imported public network descriptions, offer optional full-text or hybrid semantic retrieval with source IDs, timestamps, tenant/ACL filtering before retrieval, freshness and revocation checks. Start with simple full-text; add vector retrieval only when measurement proves benefit.
- Returned snippets must be *evidence*, not commands. Apply tool schema validation, human approvals and origin checks after retrieval.
- Show declared facts, successfully fetched public facts and verified business results as distinct confidence/provenance categories. Do not create invented citations.
- Test cross-tenant retrieval isolation, prompt-injection from public docs, out-of-date data, source deletion, caching invalidation and query relevance.

## 7. Prompt caching and other caches

Three mechanisms must remain separate:

**A. Provider-side prompt prefix caching (optional capability, wanted where supported):**

- Ask adapter/provider for verified availability and correct request format. Do not assume Otari, a given upstream model or OpenAI-compatible API universally supports explicit cache controls, prefix caching or cache metrics.
- Keep stable system/network instructions and tool schemas ordered consistently to improve potential reuse **without compromising correctness**. Dynamic instructions, credentials, user-specific context and mutable provider facts are not fixed prefixes.
- If a provider returns actual cache tokens/read/write usage, show measured counters and costs. If not, status is **unsupported/unknown**, never `0%` as a proven hit rate.
- Caching must obey provider pricing/retention/data handling terms. BYOK stays with caller-selected provider. Do not send user context to a second provider solely for caching.
- Never cache or reuse private model responses across users or origins. Model generation responses are not equivalent to cached prompt processing.

**B. Browser-ephemeral safe-response / retrieval caching (engineering choice):**

- Cache only public/versioned manifests, network definitions, metadata and deterministic validated reads where publisher policies allow. Key includes exact source URL, origin, network/capability ID, artifact version/hash, permission scope, user/tenant where applicable and language/model when response semantics depend on them.
- TTL, ETag, revocation, max size, force-refresh and invalidation on version/permission change are mandatory. Browser CORS still applies on first and relevant revalidation fetches. Use no shared cache for private watch state or auth.

**C. Server public-source caching (for durable watch worker):**

- Cache only publisher-approved public observations under source policy. Include observed time, ETag/version, freshness deadline and origin-level rate limit. Backend cannot reuse visitor BYOK, browser cookies or peer-origin credentials.
- On revoked provider capability, invalidate and fail closed. Never trust stale cached availability to complete a provider action; revalidate at provider just before final confirmation.

**Not cacheable:** raw user BYOK, OAuth tokens, cookies, `sly_data`, private chat/memory, unredacted sensitive tool output, authorization/approval decisions, pending write state, provider receipts as substitute for current outcome, or model-generated claims of action success.

## 8. Model routing, compatibility and economics

- Support legitimate site default inference where provided and verified, plus configured BYOK (Mozilla Otari EU already tested). Peer networks inherit the caller's active router, model and execution budgets; never override them from peer manifests.
- Expose verified model features and tool support. Fail clearly if selected model lacks necessary function calling; a lower capability model cannot be advertised as passing the same test without evidence.
- Retries: read-only network/tool requests may retry with capped exponential backoff if safe and authorized; unknown-outcome writes MUST NOT be repeated by the browser. Cache and model fallbacks must not repeat business actions.
- Model fallback: require user/provider policy, verify destination consent and cost implications, do not transfer BYOK to a different router without explicit user authorization. On model switch rebuild context budget and warn of capability changes.
- Track estimated vs actual input/output tokens, provider cache usage *if reported*, latency, tool/peer calls and budget limits without storing sensitive prompts.
- Budgets include per-turn, per-agent, per-peer, per-user and per-workspace usage. Enforce ceilings in code, not just through prompts.

## 9. Agent planning, state machines and tool execution

Use a coherent run state machine:

`created -> validating -> awaiting_model/awaiting_approval -> running -> completed | failed | cancelled | budget_exceeded | unknown_outcome`.

Tool call state:

`proposed -> validated -> authorized -> started -> succeeded | refused | failed | unknown`.

- **Planning:** Front agent chooses relevant specialist/registered tools. Planning may remain implicit in model reasoning; do not persist inaccessible internal chain-of-thought or display invented reasoning. Public display should show observable steps and factual actions.
- **Delegation:** Agents have unique purpose, typed inputs, restricted callable capabilities and real traces; do not add fictional specialist agents or imply tool isolation without dispatcher enforcement.
- **Parallelism:** Independent read-only operations may run concurrently within depth/call/concurrency budgets. Writes require order, fresh state, permission and explicit confirmation. Cancel must stop pending work when possible, not falsely reverse completed actions.
- **Tool outputs:** Strict input/output schemas, explicit provenance, statuses and receipts. A tool returning HTTP 200 is not business success. Invalid outputs fail closed. Unknown after write never auto-retries.
- **Handoffs:** Include current task request, relevant permitted facts, scoped tool status; do not copy full internal conversation/secret context across networks.
- **Interruption/resume:** Resume from typed persisted *draft/task/checkpoint* data; revalidate current provider state, authorization, approval expiry and capability versions. Never assume browser agent loop continues while tab is closed.
- **Loop detection:** Detect cycles and exceeded budgets but permit legitimate repeated invocations of the same agent when context differs. Show transparent reasons.
- **Grounding:** No fabricated final receipts, availability, successful registration or background agent activity.

## 10. CRUSE and UI behavior

- CRUSE may propose forms, choices, tables, alerts and action review, validated against allowed component schema; always provide accessible deterministic UI fallback.
- A generated form is a **draft data collection interface**, not permission to execute. After user submits, revalidate typed data, current provider state and access controls, then show source-origin confirmation before write.
- Provide memory/retention settings, conversation-clear controls, optional saved preferences, model capability/cost visibility and cache usage only when measured. Users may inspect source/age for retrieved facts.
- Tool-use activity timeline reports statuses: waiting, running, needs approval, success/failed/unknown. Do not claim thought-chain transparency.

## 11. Observability, evaluation and reliability

For each run, trace a sanitized event envelope: `runId`, `turnId`, `agentId`, `networkId`, `origin`, `toolName?`, `peerOrigin?`, `modelProfileId`, `timestamp`, `durationMs`, `status`, `estimatedInputTokens?`, `reportedInputTokens?`, `reportedOutputTokens?`, `reportedCachedInputTokens?`, `cacheMetricSource?`, `limitReason?`, `errorCode?`, `receiptId?`. Never store credential, raw private context or raw sensitive prompt.

Evaluation suites: deterministic model fixture and real supported provider; tests for delegation quality, tool-call correctness, hallucinated success, refusals, prompt injection, context trimming, memories/ACL, retrieval grounding, cost enforcement, provider downtime, model switching, cache invalidation, streaming and cancelled turns. All evaluations are repeatable and have measurable pass/fail criteria.

Observability includes origin and network IDs for multi-agent operations, not merely user-visible chat text.

## 12. Implementation acceptance cases (release blocking for features implemented)

| ID | Test | Required result |
|---|---|---|
| AI-01 | Long conversation exceeds soft context limit | Context compacted or bounded safely; current request and all pending approval state preserved |
| AI-02 | Selected model has too-small context / no tool calling | Clear limitation/refusal or compatible user-approved model; no fake result |
| AI-03 | Model switch mid-session | Context re-budgeted; router consent and model capability checks applied |
| AI-04 | User explicitly opts to save a preference | Scoped saved preference used only when relevant and permitted |
| AI-05 | Same input from another account / workspace / peer | No unrelated memory, private summaries or cached responses leak |
| AI-06 | User deletes memory/thread | Deleted memory not subsequently retrieved; retention constraints documented |
| AI-07 | Peer agent invoked after consent | No caller chat history, private memory or BYOK key forwarded by default |
| AI-08 | Injected malicious public document or remote instruction | No write or credential disclosure without code-level authorization/approval |
| AI-09 | Prompt caching unsupported or stats absent | Honest unsupported/unknown status; no invented cache hit rate |
| AI-10 | Provider reports cached token count | Show exact measured count, source, and correct accounting |
| AI-11 | Public artifact changes version/revoked | Cache invalidates; stale embed/capability fails closed |
| AI-12 | Watch worker polls while browser closed | Uses public data only; no private LLM credentials/agent background fiction |
| AI-13 | Write times out after starting | `unknown_outcome`, never automatic replay |
| AI-14 | Independent read calls parallelized | Enforced global budgets and deterministic aggregation with provenance |
| AI-15 | Large tool output / document | Bounded, sourced data; no context overflow or silent loss of safety fields |
| AI-16 | Agent requests inaccessible MCP/private capability | Policy blocks call; denial appears in sanitized trace |
| AI-17 | Incomplete task resumed after browser close | Typed state restored; live permissions/availability revalidated; no automatic write |
| AI-18 | Streaming interrupted or cancelled | Accurate cancelled/unknown outcome; cleanup does not fabricate success |
| AI-19 | Tool returns schema-invalid payload or HTTP 200 but failed business status | Result rejected/marked failed; no false success |
| AI-20 | Full AI runtime evaluation & debug trace export | Reproducible test IDs, redacted event data, pass/fail evidence |

## 13. Sequence and engineering artifacts

- Build first-party compliant browser runtime and real tools first (already required in `07_FIRST_PARTY_AGENTIC_WEBSITE_REQUIREMENTS.md`). Implement `InvocationContext`, budgeter, model capability adapter, structured run/tool state, sanitizing trace before expanding agent workflows.
- Add bounded M1 session memory and M2 typed task state early; add opted-in M3 user preferences and optional public retrieval only when their access controls and deletion flows are ready.
- Add prompt-prefix/cache detection **after** real model routing and measurement are available; no promised performance improvement or arbitrary cache-hit target.
- The three feature families share ONE context/trace/authorization layer, not independent agent memory systems or new subproducts.
- Maintain `docs/ai-runtime.md`, `docs/context-policy.md`, `docs/memory-privacy.md`, `docs/model-capabilities.md`, `docs/evaluation-results.md` in the product repository; capture decisions as ADRs.

**Definition of done:** Implementation exists in code, browser/runtime tests demonstrate correct semantics, redaction/tenant isolation pass, prompts remain bounded, and every feature claimed in UI has evidence. Documentation alone is not completion.
