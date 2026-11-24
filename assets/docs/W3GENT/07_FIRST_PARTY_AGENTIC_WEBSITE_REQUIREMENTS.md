> **v1.4:** This specification is a **Track H mandatory foundation**: first-party W3GENT browser-run agent network and real site actions must ship before hackathon submission. Check baseline applicable at submission period start and newer compatible additions separately.

# W3GENT: First-Party Agentic Website Contract and Acceptance Gate

**Status:** Mandatory, core product architecture (not an optional integration or a secondary demo).
**Relation to master specification:** Expands FR-060 through FR-067, Stage A05, and OAW-01 through OAW-07. This document does not replace the master specification or create a separate product.

## 1. Non-negotiable product identity

**W3GENT must itself be a publicly accessible, functioning, conforming Open Agentic Web website.** Its multi-agent network is a first-class entry point to the *same* features and underlying state as its visual product interface. W3GENT also helps users discover, connect, test, reuse, monitor and invoke capabilities of other agentic sites. These are different responsibilities, and **both must work**.

A normal SaaS dashboard that merely lists other agents, generates JSON, or calls an LLM behind an API does **not** satisfy this requirement. A cosmetic chat box that answers questions but cannot perform W3GENT operations is also insufficient.

**Architecture invariant:** Same source of truth, validated domain services and policy enforcement for all interaction channels: manual UI, W3GENT's own browser agents, public SDK, embed and service APIs. The browser agents must not maintain a second fake data store.

## 2. W3GENT's own public agent bundle

Production W3GENT public site MUST expose (at real HTTPS URLs):

| Artifact | Purpose | Verification |
|---|---|---|
| `/agent-manifest.json` | Public index; registers at least one W3GENT network by stable name, `front_man`, and public `hocon` file | `fetch` returns valid JSON and exact network entry |
| `/w3gent.network.json` | Resolved, declarative Neuro SAN-compatible HOCON/JSON agent graph with at least 2 meaningful agents | Validates with pinned runtime; no unsupported includes, secrets or executable definitions |
| `/links.json` | Public publisher-owned peer bindings (possibly empty at first) | Loads successfully; named references match resolved bindings |
| `/runtime/` with documented JS entry point | Browser agent execution bundle, pinned and attributed | Browser loads it and invokes actual agent graph, not a server-only replacement |
| UI surface | Native W3GENT agent interaction interface plus ordinary visual controls | Works from a new browser session |
| Registered local actions module | Provides real W3GENT domain capabilities through validated handlers | Browser tool calls change/read the same data visible in manual UI |

Cross-origin partner artifacts must have correct CORS. HTTPS in production; loopback HTTP is only for local testing. W3GENT's exact published network URL is derived from the manifest's site base plus network name. Pin versions and validate against the challenge-applicable baseline specification *and* documented compatible extensions; do not silently assume draft version 0.3 was the only baseline.

## 3. Required first-party agent responsibilities

Use meaningful specialists. Names below are proposed stable identities; adjust only with coherent updates to manifest, tests and documentation.

| Agent | Role | Invokes / delegates to |
|---|---|---|
| `front_coordinator` | Public entry point. Determines whether the user wants to inspect/connect networks, reuse a capability, or manage a watch. Routes requests and reports results accurately. | Specialists, CRUSE and approved local actions |
| `network_specialist` | Inspects known networks, summarizes verified compatibility, helps propose links and explains failures. | Actual network-inventory/test services; explicit authorized peers |
| `capability_specialist` | Lists verified capability contracts, prepares share/embed definitions and action proposals. | Actual capability registry and preview services; never self-authorizes remote writes |
| `watch_specialist` | Reads saved watches, interprets public condition evidence, helps prepare and validate subscriptions. | Actual watch database/services via validated site actions |

All agents require meaningful descriptions, invocation schemas and restrictions; limit available tools per agent as supported by the pinned runtime, or enforce additional agent-specific permissions in W3GENT's domain services. Do **not** claim built-in per-agent isolation the runtime does not provide. If no LLM supports a requested operation, return an explicit error or a deterministic fallback, not invented completion.

## 4. Concrete first-party website actions

The following is the initial **functional contract**; names and schemas must be implemented and tested against the pinned runtime's action registry. Every action has a typed input schema, effect class, permission checks, truthful output and trace event.

| Example action | Effect | Genuine result and conditions |
|---|---|---|
| `get_workspace_state` | read | Returns an access-filtered snapshot of the actual current workspace, relevant networks, capabilities and watch counts. No hidden secrets. |
| `inspect_published_network` | read | Reads a previously approved/registered public network and reports real manifest/network structure and validation results. A new third-party contact still requires consent. |
| `run_connection_check` | read / bounded test | Performs a real runtime-based validation/peer consultation where the user approves contact; returns observed evidence, not a made-up pass. |
| `list_published_capabilities` | read | Returns actual registered capability IDs, origins, states and available action contracts. |
| `prepare_capability_share` | write draft | Creates or previews a valid versioned share/embed configuration. Publishing remains explicit and permission-checked. |
| `list_user_watches` | read | Returns only watches the authenticated user can access; guest demo gets safe seeded data only. |
| `prepare_watch` | write draft | Validates and previews a watch expression based on a real, approved public source. Activating it requires explicit review and authentication as appropriate. |
| `activate_watch` | write | Persists an authorized watch and its schedule; server enforces user permissions and quotas. |

The runtime may label write classes differently; respect its actual effect semantics, and apply W3GENT's stronger confirmation rule for all persistent or sensitive changes. Publish only actions allowed for model use. Do not hand the agent raw database access or arbitrary HTTP fetch.

**Owner website actions and remote provider actions are different:** W3GENT local actions operate on W3GENT state; remote actions remain provider-owned, use exact-origin authorization, and provider-side confirmation. W3GENT must not assume remote booking or payment capability just because a peer has an agent network.

## 5. Mandatory interactive behavior

A judge or new visitor must be able to perform all of these in the **W3GENT website itself**:

1. Open public W3GENT HTTPS URL and inspect its manifest and resolved agent network at documented public URLs.
2. Open W3GENT's built-in agent interface (not an external editor or only a generated sample).
3. Ask: **"What agentic networks are available in this workspace, and which ones are compatible?"** The `front_coordinator` delegates to `network_specialist`, which invokes a real read/inspection action and shows source-backed results identical to the visual workspace.
4. Ask: **"Show reusable capabilities published by Provider A."** The agent consults real canonical capability records, and offers a navigable CRUSE result or accessible structured UI. An unavailable capability is identified as unavailable, not fabricated.
5. Ask: **"Create a watch draft for two seats under the stated price cap."** The agent uses the actual source schema and displays a typed CRUSE review form. Submission generates a validated draft. User approval is separate from activation.
6. Use W3GENT to consult a partner site's *exact named network* after browser origin consent; the peer executes in the W3GENT visitor's browser with the caller's model and within the caller's budgets.
7. If an action on another provider is requested, W3GENT presents the provider-origin authorization and confirmation flow, and reports the actual receipt or `unknown`, not a model assertion.
8. Repeat representative operations manually in the visual UI and verify the underlying objects and results are shared with agent interactions.

The agent interface must support standard UI fallback for operations requiring accessibility or when CRUSE is unavailable. No agent may bypass server role checks or a browser/provider confirmation merely because the model requested it.

## 6. Inference and judge access

- Use Mozilla Otari and user-configurable OpenAI-compatible provider profiles as planned. Keep BYOK in the browser, scoped to the caller; never place model keys in manifests, prompts, logs, peer requests or hosted watch workers.
- A conforming runnable path must exist for judges. **Provide a working publisher-funded/default inference path or a genuinely free, quota-limited demonstration mode that executes the actual browser agent network.** A canned replay is not proof of inference or conformance.
- If the default requires hosted infrastructure, it must implement legitimate, secured inference forwarding and publish limits; do not place server-paid API credentials in browser JavaScript. If no-key inference cannot be provided, state that as a release blocker until a conforming alternate verified evaluation path exists, rather than falsely claiming unrestricted judge usability.
- Different origins, credentials, errors and rate limits must behave visibly. Limit tokens, time, invocations and abuse. No shared public secret embedded in JavaScript.

## 7. Test and evidence gates: DO NOT SHIP unless they pass

First-party conformance is a **release gate, not a feature checkbox**:

- **FP-01 Public publishing:** independent HTTPS GETs retrieve manifest, resolved network and links; pinned runtime boots and validates.
- **FP-02 Real model:** fresh browser performs model-backed agent reasoning through the supported default or user-selected route; model unavailable yields truthful setup/error state.
- **FP-03 Meaningful delegation:** trace proves `front_coordinator` → specialist, not only one chat agent impersonating multiple nodes.
- **FP-04 Grounded local tool:** browser trace proves W3GENT's own registered action ran with schema-validated arguments and produced real persisted/read state; manual UI confirms it.
- **FP-05 Consent and peer:** user chooses a known independent partner, sees destination/purpose before contact, approves, and the exact named peer network runs locally in the caller browser.
- **FP-06 Key isolation/private context:** synthetic test key is absent from peer requests, prompts, tool arguments and logs. Private `sly_data` is deny-by-default.
- **FP-07 Safety failures:** malformed graph, missing agent, cycle/over-budget request and denied origin fail visibly without invoking unauthorized actions.
- **FP-08 Actions/CRUSE:** CRUSE inputs validate; persistent changes require deterministic human review; revoked/forged remote action requests fail closed; receipts are sourced from owner.
- **FP-09 Judge access:** fresh incognito user follows README without private developer credentials and can execute the primary approved evaluation path. Record any login/mock limitation explicitly.
- **FP-10 Evidence:** automated tests + real browser video + public deployed source URLs + redacted execution trace show the feature actually works.

Do not mark FP-01 through FP-10 complete from code review alone. Save evidence under `docs/evidence/` (redacted screenshots, public URLs, test output and source commit). Never present official demo sites as if they were original W3GENT functionality.

## 8. Correct build sequence and definition of done

**First-party foundation MUST precede heavy platform feature work**:

1. Pin the challenge-applicable official spec, code license, website-enabled runtime source commit/hash and verified model path.
2. Scaffold **one W3GENT website** and ordinary UI with a real state layer; publish W3GENT's own manifest, links and resolved network.
3. Implement at least `front_coordinator`, `network_specialist` and two grounded actions that read actual W3GENT state. Prove browser execution and traces.
4. Enable peer linking, consent, BYOK isolation, failure handling, and at least one accurate first-party-to-partner call. Prove baseline conformance with negative tests.
5. Extend the **same** website and services across all three equally important feature areas: connections/testing, reusable capabilities/embeds, and monitoring/subscriptions/authorized follow-up. Add specialist agents and capability catalog as functionality becomes real.
6. Add persistent services, publisher-owned demo sites, secure bridge actions, CRUSE and real receipt testing. Then complete all official interoperability and FP acceptance tests on public HTTPS origins.

**Done =** a real deployable W3GENT product whose own published browser-agent network can execute approved W3GENT operations AND whose unified UI, provider integrations and subscriptions work against genuine data with measured test evidence. Scope is the full product vision; the sequence is about sound engineering, not deadline-driven feature cuts.

## 9. Instructions to coding assistants

When work starts, explicitly acknowledge: **"W3GENT itself is the agentic website; it is not a non-agentic control panel."** Before writing unrelated UI or infrastructure, identify the public files, W3GENT agents, registered local actions and FP test plan. If code does not implement them, mark the project **NOT CONFORMING**. Do not pretend these tests are passed just because sample Cognizant sites work.
