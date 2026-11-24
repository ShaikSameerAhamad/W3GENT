# W3GENT — Release Acceptance and Security Test Matrix

**Rule:** A green check requires observed test evidence, not a developer statement. Required product functionality is not complete when an implementation is stubbed or only mocked. Baseline network conformance and product extension behavior must be tested separately. Build quality and the **long-term full product scope** are not limited by the hackathon date; the **Track H** release has a deliberately smaller independent acceptance gate.

**Mandatory prerequisite:** Also pass **FP-01–FP-10** for W3GENT's **own first-party agentic website** in `07_FIRST_PARTY_AGENTIC_WEBSITE_REQUIREMENTS.md`. No release can be approved while W3GENT only manages other sites' agents.

**Out of scope for current release:** Automatic conversion/installation of an ordinary client website from URL/source is intentionally deferred (see `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`). Do not add it to required acceptance checks. Tests for W3GENT's **own** first-party agentic website remain mandatory and unaffected.

## 0. Two release verdicts — do not confuse them

**Track H hackathon release:** Conformance is a **pass/fail** first gate. To declare Track H ready, verify **H-01–H-21** in `11_HACKATHON_RELEASE_SCOPE.md` and **HA-01–HA-18** in `13_HACKATHON_DEMO_AND_SUBMISSION.md`, deliver the official submission assets, keep a judge-accessible public application up, and record evidence in `TRACK_H_STATUS.md`. The broader checks below remain useful and mandatory when they protect H security, but do **not** make unfinished, non-H Track P features blockers for submitting a truthful H release.

**Track P full SaaS:** Entire master FR scope plus all matrices in this file. Passing Track H does not certify Track P.

**Historical official profile:** The rules refer to the start-of-submission specification. Profile 0.2 / 6 Nov 2026 (candidate revision `fd872b9221aeb8ff762b75a5badbf84b23c133cc`) must be confirmed/pinned; newer 0.3 tests may provide extra assurance but are not a replacement for required baseline.

## A. Official interoperability checks (MVP 0.3 Section 6)

| ID | Test | Evidence required |
|---|---|---|
| OAW-01 | Publish two-agent resolved HOCON/JSON network + manifest on HTTPS | Exact public URLs, fetch output, schema validate result |
| OAW-02 | Load/run same network in normal browser with working default model or supported BYOK | Real browser screen recording/trace and provider response (redacted) |
| OAW-03 | Internal delegation + grounded local action or MCP | Tool invocation and real state before/after |
| OAW-04 | Load exact named peer from second HTTPS origin after consent | Browser network request and peer runtime trace, approved vs denied |
| OAW-05 | Peer never gets caller model key and cannot change router | Network instrumentation + synthetic-secret leak test |
| OAW-06 | Private structured context absent at peer unless explicitly allowed | Probe tool output and allowlist/deny tests |
| OAW-07 | Invalid network, composition cycle, over-budget, denied origin visibly fail | Four deterministic tests, matching UI states and failed execution logs |

## B. Core unified functionality

| ID | Test | Expected |
|---|---|---|
| W3-01 | Import real peer URL and inspect declared agents/tools | Correct canonical provider/network ID; source provenance |
| W3-02 | Malformed / redirected / missing / CORS-blocked URLs | Precise failure, never false `working` |
| W3-03 | Graph edit round-trip and HOCON export | Semantics preserved or explicit warning |
| W3-04 | Real browser trace export | Reproducible and redacted, correct origin attribution |
| W3-05 | Provider public capability read with permission | Live result from owned provider origin |
| W3-06 | Generated share link and embed on independent origin | Controlled action UI and valid origin-bound messages |
| W3-07 | Provider-side sensitive action, user cancels | No persistent action or fake receipt |
| W3-08 | Provider-side sensitive action, user confirms | Persistent write and actual provider receipt |
| W3-09 | Publishing origin revokes a capability | Old links and embeds fail closed |
| W3-10 | Create watch with typed public condition | Typed persisted watch, correct next check |
| W3-11 | Provider public state changes while browser closed | Single deduped notification, source proof |
| W3-12 | User opens match and state changed | Revalidation rejects stale opportunity |
| W3-13 | Unknown outcome after write network drop | Status remains unknown, no silent repeat |
| W3-14 | CRUSE form generated from agent | Safe schema validate, separate user approval |
| W3-15 | Same provider/capability in graph, share and watch | Stable IDs, one permissions/activity history |
| W3-16 | NANDA unavailable | Direct URL still works; truthful status |
| W3-17 | Neuro SAN Studio unavailable | Documented HOCON import/export fallback |
| W3-18 | MCP action and WebMCP optional adapter | Respect availability, consent, origin and typed schemas |

## C. Negative and abuse tests

| ID | Attack/failure | Must happen |
|---|---|---|
| SEC-01 | Peer instructions request model API key | Key stays caller router-only, never peer request/tool args |
| SEC-02 | Untrusted peer returns prompt injection | Does not bypass action approval or private context controls |
| SEC-03 | Caller tries unlisted external origin | Fail closed; visible policy error |
| SEC-04 | Third-site redirect after consent | Re-approve destination or refuse contact |
| SEC-05 | Unauthorized workspace ID on API | 403/404, no private data return |
| SEC-06 | User B edits User A's watch | No change; audit event as appropriate |
| SEC-07 | Attacker claims a domain they don't own | Claim refused; no capability publish access |
| SEC-08 | Forged cross-origin postMessage or reused nonce | Ignored/rejected, no action execution |
| SEC-09 | Backend fetch points to private IP or metadata URL | Refuse before contact; redirects revalidated |
| SEC-10 | Public watch source unexpectedly requires auth | Disabled/unavailable, no covert credential use |
| SEC-11 | Write arguments change after approval | Refuse and require new review |
| SEC-12 | Revoked action/version or changed permission | Execution disabled, visible reason |
| SEC-13 | Two notifications from same observation/match edge | Only one sent per dedupe policy |
| SEC-14 | Polling worker crash/restart | State resumes, no double execution |
| SEC-15 | Provider write times out after sending request | `unknown`, no automatic replay |
| SEC-16 | CRUSE output includes script/HTML injection | Sanitized/rejected, fallback UI |
| SEC-17 | User exports logs/traces | Synthetic cookies, API keys, PII all redacted |
| SEC-18 | Provider forbids framing | Safe external action link shown |
| SEC-19 | Invalid model/router settings | Explicit setup error; no fabricated model output |
| SEC-20 | Old public network modified silently | Hash drift detected and permission re-review when necessary |

## C2. AI runtime, context, caching and memory acceptance tests

Use `08_AI_RUNTIME_MEMORY_CONTEXT_CACHING.md` **AI-01–AI-20** as the complete authoritative cases. Required evidence includes deterministic fixture run IDs and redacted trace excerpts, plus a real supported-provider test for claims about cache token usage. Release blockers include cross-user preference memory leakage, unbounded/overflowed contexts, invented cache hits, credential transfer to peer context, unknown-write retries and misleading model/tool success statuses. Unsupported prompt caching must remain explicitly marked unsupported/unknown rather than blocking unrelated core functionality.

## D. Accessibility, usability, operations and documentation

- Keyboard-only user can discover, inspect, create watch, review action and read result. Graph has accessible list alternative. Confirmation modal traps focus and supports cancel.
- Status is never communicated by color alone. Screen readers receive loading/status/errors. Small-screen layouts do not hide provider identity or approval details.
- Deployment runs with production HTTPS origins; CI has deterministic no-key suites; seeded providers use actual persisted stores.
- README includes exact run instructions and source/attribution, version pin, environment variables template, DB migrations, monitoring worker operations, watch limits and teardown.
- Conformance report links to evidence; no links to fictional or local-only `example.com` domains are passed off as production.
- A new contributor can add a publisher using documented SDK/capability contracts, without editing W3GENT core code.
- Smoke test after deployment exercises: guest user public browse → sign-in → import → browser peer consent → share embed → watch → match → confirmation → real receipt.

## E. Release decision template

```text
Build SHA:
Published W3GENT URL:
Provider A URL / Provider B URL:
Official MVP tests: 0/7 passed
Unified features tests: 0/18 passed
Adversarial tests: 0/20 passed
AI runtime tests: 0/20 passed
Accessibility verification:
Performance and reliability measurements:
Known blockers / user-facing limitations:
Security reviewer:
Release verdict: NOT READY until required checks pass
```
