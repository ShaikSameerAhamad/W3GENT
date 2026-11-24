> **v1.4 release rule:** Track H should expose only proven functional surfaces for **Connect → Verify → Reuse → Watch → Approve** as defined in `11_HACKATHON_RELEASE_SCOPE.md`. Advanced routes in this document remain Track P. Hide or honestly label unfinished features. The full design quality goal is retained.

# W3GENT — Unified Product Design and Interaction Contract

This is ONE product UI, not separate applications. Design for a premium, trustworthy developer-and-user platform. Do not invent a brand palette or logo as settled: establish tokens, provide a coherent initial implementation, and keep branding replaceable.

**Scope clarification:** Discovery URL input is for published agent-network URLs or supported discovery metadata on existing agentic sites, **not** a promise that pasting any ordinary website URL automatically converts it into an agentic website. Client-site automatic agentification and CMS one-click installation are future roadmap. See `09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`.

## Global shell

Desktop: left or top primary navigation, main content, optional context inspector, unified user/workspace switcher. Mobile: accessible collapsed navigation and responsive panels. Primary surfaces: Overview, Discover, Workspace/Graph, Capabilities, Watches, Activity/Traces, Settings, Documentation. A user should always understand which provider, capability, network and origin they are handling.

**Global reusable components**: origin badge, verified/unverified status, capability effect badge (`read`/`write`/`irreversible`), action permission summary, consent review card, provider-owned window launcher, typed form/CRUSE renderer, trace timeline, error explainer, code editor with schema errors, version diff viewer, watch condition builder, fresh/stale source indicator, provider receipt card, empty state, toast, skeleton, pagination and command search.

## View contract

### `/app` — Overview
- Summary of connected networks, published capabilities, active watches and recent activity, scoped to signed-in workspace/user.
- Calls to action: import network, create connection, publish supported action, create watch.
- No fake metrics: `0` means zero verified records; missing provider data means `unavailable`, not a randomly generated number.

### `/app/discover` — Discovery & Network Inspection
- URL entry supports exact peer-network URL, not only homepage URL; optional on-ramp can resolve allowed published discovery metadata, labeled accordingly.
- Before contacting a different origin, show origin, purpose, request summary and explicit consent controls.
- Results show verified source URL, definition hash, front agent, internal agents, declared actions, tested availability, permission policy, capabilities and network schema warnings.
- Search filters: source type, validation, capabilities and provider. Be explicit whether results are publisher-declared, browser-tested, or cryptographically/ownership verified.
- Failure variants: not found, invalid, CORS, consent denied, unsafe redirect, stale version, unsupported protocol, unreachable. Render retry only where safe.

### `/app/workspaces/:id` — Graph, Configuration and Tests
- Node types: first-party agent, remote agent/network, MCP endpoint, site action, watch source, approval boundary. Arrows show callable direction and optional policy.
- Side panel shows exact origin, schemas, tools, instructions hash, policy and edit controls. Provide keyboard selection, zoom, pan, fit and list/text alternative to canvas.
- Edits are drafts until validated. Show what will change in manifest/network/links, including new third-party contacts, before export.
- Test panel: setup with router and sample question, start/stop, real-browser invocation, events, error classes and downloadable redacted diagnostic record.
- Clicking “Fix” never edits another publisher's CORS headers or policies remotely; provide exact suggested instructions and re-run tests after their change.

### `/app/capabilities` — Reusable Actions
- Inventory grouped by verified owner/origin, with effect, inputs, output, bridge mode, version, allowed callers, revoked/paused state.
- Safe share flow: choose a published capability; explain destination/origin, schema, potential consequences, permissions, expiration and embeds; generate a link and iframe snippet with version pinning.
- Safe form preview is deterministic from typed schema or validated CRUSE, and can run an approved read. For personal data or payment, send user to provider window.
- Write flow: 1) intent and arguments; 2) permission and provider origin; 3) provider window auth/final confirmation; 4) provider receipt or unknown/failed. Never hide stage 3 in a button's vague label.
- Revoked/deprecated actions show warning and disabled execution, not a broken invisible control.

### `/app/watches` — Conditions and Follow-up
- Primary card: source/provider, clear natural language condition, current observed state, last checked timestamp, next scheduled check, match evidence, delivery option, control state.
- Wizard: select approved public source → choose typed field and operator → preview against fresh sample → review cadence/alerts → save. Do not allow unsupported fields or conditions that require a hidden credential.
- Lifecycle: active, paused, matched, completed, error; actions to pause, resume, edit, delete and inspect history.
- Match card states clearly: “Condition matched at [source time]”, not “Reserved” or “Guaranteed”. On action, revalidate and use provider-controlled write.
- Notification preferences include explicit opt-in, quiet hours, timezone and frequency; in-app baseline should work without any external channel.

### `/app/activity` — Trace, Alerts and Receipts
- Unified activity timeline combining network test events, action proposals, permission decisions, provider receipts, watch matches and notified events.
- Filters by type, network, provider, capability, date and status. Each event links to its exact source record and trust/verification level.
- A tool execution trace is not a confirmed transaction. Highlight “unknown outcome” and offer safe provider status lookup where supported.
- Export redacted trace and diagnostic report; audit export pipeline for sensitive values.

### `/app/settings` — Model, Security, Integrations
- Model configuration: provider, base URL, model, credential entry and clear “what is shared” explanation. Client BYOK must not be submitted to W3GENT's backend or share/monitor endpoints.
- Security: trust approvals, allowed origins, workspace roles, credential deletion. Do not silently persist contact approval across sessions when spec defaults are per-contact.
- NANDA and Neuro SAN Studio integration status, with real availability and documented fallback actions.
- Notification preferences, account deletion, data retention, diagnostics opt-in.

## Accessibility and UX quality acceptance

1. WCAG 2.2 AA target: semantic headings/controls, discernible labels, contrast, focus rings, keyboard operations, reduced motion, live error/status announcements and accessible dialog focus trapping.
2. Every primary task is usable without an LLM model key when deterministic metadata/forms can suffice. Running an agent without a configured model must explain the setup requirement.
3. Never rely solely on color for statuses or make “Allow” the default for irreversible actions.
4. All asynchronous interfaces need distinct loading, empty, denied, partial, failure, stale, expired and success variants.
5. Long operations show current step and cancelability; backend watches never claim a job happened earlier than it actually did.
6. Desktop graph must have a text/tree list alternative for accessibility and debugging.
7. User-visible technical errors should translate to clear cause + next action, with expandable exact details for developer users.
8. Provider origin and action consequences must be visible immediately before approval. No hidden irreversible step inside a chat stream or CRUSE generated UI.
