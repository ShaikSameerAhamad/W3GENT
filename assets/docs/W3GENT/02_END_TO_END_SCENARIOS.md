> **v1.4:** For Track H, the binding end-to-end path and HA tests are defined in `11_HACKATHON_RELEASE_SCOPE.md` and `13_HACKATHON_DEMO_AND_SUBMISSION.md`. These existing scenarios remain the full Track P test inventory; only H-relevant cases are hackathon release blockers.

# W3GENT — End-to-end scenarios and acceptance examples

Each scenario is a real, executable E2E test definition. Use two independent, persistent fixture publishers **Provider A (workshops)** and **Provider B (events)**, plus W3GENT on its own HTTPS origin. Simulated time is allowed in automated tests; the live demo must use persisted provider state. Every status shown to users must be justified by a real outcome.

## Scenario 1: Discover and inspect an agent network

**Given** a user supplies Provider A's exact published network URL; **when** the user authorizes contact; **then** W3GENT retrieves public manifest and declaration through browser CORS, validates exact network match, shows front agent, internals, reachable MCP/tools, declared permissions, artifact hash, source time and verification state. **Then** the same provider is visible in the shared registry, graph and capability inventory. **Not allowed:** reinterpreting a near-miss network name as a match.

## Scenario 2: Connect websites and execute a peer call

**Given** Provider A and B are publicly hosted on distinct origins; **when** the developer adds Provider B as a peer of A, reviews origin policy and runs a test; **then** a consent card appears before external contact, the peer's published definition loads, and peer front agent executes in caller's browser using caller's model/router. The trace names touched origins and agents without exposing keys. On denial, no peer request is sent. Exported connections preserve allowed origins and exact network URLs.

## Scenario 3: Debug a broken connection

**Given** Provider B intentionally omits required CORS headers on public artifacts; **when** the developer tests the connection; **then** results show `blocked_by_cors` (or equivalent) with actual browser evidence and suggested publisher-side remediation. A backend metadata fetch cannot turn this failure into a green passing browser test.

## Scenario 4: Design a network and export it

**Given** a front agent, specialist agent and external peer; **when** a developer configures references and a tool input schema in visual graph; **then** W3GENT validates duplicate/missing references, merges approved configuration into a canonical network, exports manifest/links/resolved network/runtime instructions. The exported site loads in an ordinary browser without W3GENT-only custom runtime patches. Unsupported HOCON semantics receive a warning rather than silent data loss.

## Scenario 5: Publisher exposes a safe reusable capability

**Given** Provider A claims its domain and registers an approved, versioned availability read; **when** a developer creates a share link; **then** W3GENT shows actual publisher, action arguments, version, permissions and live read or a precise unsupported state. Publisher can pause/revoke; old links become inactive without W3GENT code redeploy.

## Scenario 6: Embed a capability on a third website

**Given** Provider A allows exact Origin C and provides approved bridge read; **when** Origin C embeds a generated component; **then** the iframe can display a schema-driven form, submit only allowed arguments to an origin-authorized transport and show structured results. Forged `postMessage` from Origin D or an incorrect nonce is rejected; disallowed framing falls back to a clear external launch link.

## Scenario 7: Provider-controlled write and receipt

**Given** Provider A declares an irreversible registration; **when** the user reviews the action on an embed or W3GENT and selects continue; **then** Provider A's own window handles identity, any private information and final approval. The provider validates the current state and executes against its persistent database, returning an action ID and receipt. W3GENT displays confirmed only after provider evidence. No provider action = no 'success' UI.

## Scenario 8: Build a durable watch without exposing credentials

**Given** Provider A publishes public availability with safe fields and min poll interval; **when** a user creates a condition `available_seats >= 2 AND price_minor <= 50000`, **then** W3GENT validates field types, persists the watch and due date, and a hosted worker checks only the published safe feed. It never needs browser BYOK, private `sly_data` or a logged-in provider page. User closes browser: watch still functions.

## Scenario 9: Match, alert, revalidate, act

**Given** a watch is active, initially no seats available, **when** Provider A changes its real database to add seats; **then** the worker observes a fresh public value, stores proof and sends one notification. User opens alert, sees timestamp, price and provider; on proceeding, browser performs fresh validation. If still available, user reviews and completes provider-origin action, which generates persisted receipt. The notification itself does not reserve anything.

## Scenario 10: Opportunity disappears before approval

**Given** a match alert was generated but provider availability subsequently dropped to zero; **when** user opens action; **then** revalidation detects stale information. UI explains that the opportunity has changed; returns to watching or lets user revise conditions. W3GENT must not display a booking, reservation or receipt.

## Scenario 11: Unknown write outcome

**Given** a provider operation was started and connection dropped before receipt was received; **when** W3GENT learns of timeout; **then** attempt becomes `unknown` and recheck path is offered if provider supports lookup. W3GENT MUST NOT automatically repeat the write. Idempotent retry is allowed only within explicitly provider-owned, documented idempotency policy.

## Scenario 12: Cross-site permission isolation

**Given** A invokes B but B references C; **when** the runtime tries to contact C; **then** the next-origin consent and policy checks apply. B receives only permitted request and explicitly allowlisted private structured context. Credentials and caller history are absent by default. Test by instrumenting requests; UI alone cannot prove secret isolation.

## Scenario 13: Version drift and revocation

**Given** a developer embedded A's capability v1; **when** A changes the schema or revokes v1; **then** W3GENT updates cached artifact hashes, blocks unsafe old actions, and requires a new review for expanded permissions or changed effect. An existing watch must be paused if dependent fields disappear.

## Scenario 14: CRUSE user interface, without false execution

**Given** an agent proposes a form or choice widget; **when** the runtime returns a schema-conforming CRUSE payload; **then** the browser renders validated components, collects structured inputs and shows review/confirmation separately. Malformed payloads safely fall back to deterministic form/error. A completed form is NOT interpreted as a completed provider transaction.

## Scenario 15: All three features in one cohesive product

**Given** Provider A and B participate; **when** a developer discovers both through the same registry, tests their connection, publishes a reusable capability from A, and a user watches a condition on A/B; **then** a single activity view shows connected network, capability, watch, match, consent and provider receipt under the SAME stable provider and capability IDs. No duplicate accounts, logs or permission subsystems.

## Scenario 16: NANDA and Studio genuinely optional at runtime

**Given** NANDA is unavailable; **when** a developer imports a direct URL; **then** core discovery and connectivity still work, while NANDA-specific UI says unavailable without inventing search results. **Given** Neuro SAN Studio public APIs differ from expectations; **when** user selects Studio authoring; **then** W3GENT offers documented HOCON export/import or launch, not an invented API.

## Scenario 17: Abuse and authorization

**Given** attacker guesses watch, workspace, trace, share or provider IDs; **when** accessing sensitive endpoints; **then** API denies unauthorized access even if UI never rendered a button. **Given** a public URL supplied to the backend resolves to loopback/private/link-local IP or redirects there; **then** any server-side fetch is rejected. Browser CORS must never be circumvented to claim peer execution passes.
