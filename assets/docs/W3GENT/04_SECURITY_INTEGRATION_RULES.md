# W3GENT — Security, Data Flow and Integration Boundaries

These are architecture invariants and verification requirements; they are not optional UX preferences.

## Trust boundaries

**A. User browser / W3GENT origin.** Contains interactive UI, exact peer-network resolution, runtime agent orchestration, user-selected Otari/router key (if BYOK), consent decisions and approved local tools. Keep BYOK in browser-local scope according to pinned runtime; do not send to W3GENT API except an explicitly authorized same-origin forwarding path needed for CORS, and never use it for monitoring. Runtime JS at this origin CAN access browser-stored key; minimize scripts, CSP and supply-chain risk.

**B. Remote agent publisher origin.** Supplies public manifest, resolved network, links and explicitly shared bridge actions. Public *instructions are untrusted model input*, even though declarative JSON cannot execute arbitrary code by itself. A peer network runs within caller's browser, with caller router and limits. It receives only ordinary delegated request text (which may itself reveal user intent) plus explicitly allowed private-context fields; it must never receive model key.

**C. Provider-owned action execution.** Reads may run using provider-owned origin-checked bridge/MCP. Sensitive writes must run with provider-controlled authorization and user confirmation, preferably in provider's own window, returning a narrowly scoped receipt. A calling website's consent is not itself provider authorization. Never assume access to an arbitrary website simply because a network manifest exists.

**D. W3GENT app server/database.** Stores workspaces, capability/public source metadata, watches, sanitized traces, notifications, ownership verification and limited receipt metadata. Every read/write checks owner and member role on server. Treat every URL, JSON schema, network definition, postMessage payload and provider result as untrusted input.

**E. Durable watcher.** Runs separately from browser, uses only opt-in PUBLIC read endpoints/signed events, stores source evidence and deduplicates notifications. No BYOK inheritance and no session credentials from browser. Private authenticated monitoring requires an entirely separately reviewed hosted authentication design and is not part of baseline capability; do not silently support it.

**F. External discovery/authoring integrations.** NANDA Index and Neuro SAN Studio are integration *adapters*, not central W3GENT identity or security authorities. Verify exact current APIs before implementation. Direct URL/network creation must still work if services are offline. Never label a registry hit as cryptographically verified without evidence.

## Explicit authorization matrix (representative)

| Role | View public provider/network | Create own watch | Edit workspace network | Publish/revoke provider capability | Execute provider write |
|---|---:|---:|---:|---:|---:|
| Anonymous | Yes | No | No | No | Only if provider explicitly permits, after its authorization/approval |
| Signed-in user | Yes | Yes | Only own/editor | Only with verified publisher control | Subject to provider authentication/approval |
| Workspace editor | Yes | Own watches | Yes in assigned workspace | Not automatically: publisher claim still required | Provider-controlled |
| Publisher owner | Yes | Own watches | Assigned workspaces | Own verified origin only | Provider-controlled |
| W3GENT background worker | Public safe feeds only | No user action | No | No | **Never** |

Implement as role+ownership predicates on the API, not conditional display logic alone.

## Minimum threat-control tests

- **Prompt injection:** malicious peer instruction asks for BYOK/private messages or tool capability outside policy. Must not gain secret access or execution permission. Test data exfiltration attempts via tool args and final outputs.
- **Origin forgery and redirects:** confirm exact origins, compare scheme/host/port, validate redirect destinations and request renewed consent when different. Distinguish `localhost`, `127.0.0.1`, and `[::1]` in tests.
- **CORS:** public fetch allowed only when provider permits; server fetch success is not evidence for browser peer loading. No silent server proxy bypass.
- **postMessage:** provider bridge accepts only allowed caller origin and exact message schema, unique nonce/correlation ID, predictable expiry. Use explicit targetOrigin; ignore other windows.
- **Write safety:** wrong price/version, duplicate click, replay, stale availability, revoked capability, unknown outcome, mismatched account and unauthorized caller all fail closed.
- **SSRF:** backend metadata fetches or public-watch polling cannot resolve to localhost, RFC1918/private, link-local, cloud metadata, unsafe redirects, non-HTTPS in production or disallowed ports; pin/check DNS resolution across redirects and connection.
- **Rate controls:** origin/source-level backoff, per-user quotas, domain claims, notification and action attempt throttling, cost/token budgets.
- **Artifact integrity:** immutable versioned action contract; SHA-256 pinning, change detection, trusted publisher proof for executable capability. Cross-origin executable code optional and treated untrusted per runtime isolation requirements.
- **Privacy:** server traces, browser storage, error reports, source snapshots and logs cannot contain raw Authorization, cookies, provider tokens, BYOK secrets or unredacted sensitive PII. Test redaction with synthetic secrets.
- **Data lifecycle:** delete user/watch/workspace within documented retention and backup boundaries; hide revoked/expired provider action links.

## Provider receipt contract requirements

A trustworthy receipt must include provider identity, associated immutable action version, request/attempt ID, actual result status, issued-at, minimally necessary structured output, and verification classification. `HTTP 200` is *transport success*, not automatically business confirmation. If provider says `accepted`/`pending`, show accepted/pending (not complete). For dropped connections after write starts, status is `unknown` unless provider lookup resolves it. Never auto-retry an unknown write from W3GENT.

## Independent tests and real origins

At least three test origins: W3GENT, Provider A, Provider B, each HTTPS in staging; add Origin C for arbitrary embed test. Use distinct hostnames for loopback tests. Official skill's loopback host cookies can share credentials across ports of same hostname; use capped test keys and clear local browser storage/cookies after tests. This reference-runtime behavior is not a security design to copy to production.

## Document external integration compatibility

For each adapter record: official public docs URL, pinned revision, deployment mode, authentication requirements, origin/CORS restrictions, exact tested endpoint, version compatibility and local deterministic fallback. An unsupported feature must show `unavailable` and an honest reason, not dummy connected UI.
