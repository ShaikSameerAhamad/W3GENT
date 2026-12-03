# W3GENT: product design (hackathon release, built as the real product)

**Date:** 23 Nov 2026 · **Status:** approved by the owner on 23 Nov 2026 (builder check done; findings folded in) · **Scope:** the W3GENT site and app (`web/`), its Cloudflare backend (new `worker/`), its shared community pieces (new `community/`), and two small additive changes to the provider sites. Detailed requirements live in `assets/docs/W3GENT/` (master spec v1.0, companion docs 00–14). This document records what was decided on 23 Nov and overrides those docs where they differ.

## 1. Intent

W3GENT is a product and a startup, not only a hackathon entry. The goal is the best product of its kind; the Open Agentic Web Challenge (deadline 11 Jan 2027, 16:00 UTC) is the first release milestone. The **hackathon release** (Track H) is a complete, working slice of the same product, in the same repo. The **full product** (Track P) continues from that code.

The open agentic web lets sites publish agent networks that run in the visitor's browser and call each other. Today it's hard to:
- find agentic sites and check they really work together;
- reuse what a site allows somewhere else;
- act later, when something on a site changes. Browser agents stop when the tab closes; spec §1.1 leaves "scheduled, event-driven, background, or durable tasks" to a hosted service.

W3GENT is one place for that whole life of a web capability: **discover → verify → connect → reuse → watch → approve → act → receipt**. It's presented as one product, not as three pillars or separate tools. And W3GENT is itself a conforming agentic website: its own agents run in the visitor's browser and work on W3GENT's own records.

**Who it's for, in order:**
1. **Developers connecting agentic websites** (the first user). They paste a site's agent URL, see what it offers, prove a connection works in a real browser, see exactly why one fails, and leave with settings to paste into their own site.
2. **Site owners (publishers)**, who turn a capability their site already allows into a shareable link or embed, and can revoke it.
3. **App builders**, who embed such a capability on their own page.
4. **End users**, who watch a public condition and, when it changes, approve the provider's own action and get a real receipt.

Over time the product should cover the whole agentic-web agenda the challenge names: discovery, identity and trust, interoperability, transactions and negotiation, governance and policy. The hackathon release shows a real slice of each step of the journey.

## 2. Goals (hackathon release)

1. **W3GENT is a conforming agentic site.** At `https://w3gent.vercel.app` it publishes `agent-manifest.json`, `w3gent.network.json` and `links.json` with CORS, and runs a coordinator plus specialists in the browser on the pinned runtime. It passes every MVP §6 check, including the failure cases.
2. **Its agents do real work.** They read and change W3GENT's own records through registered `website_*` actions. Every change waits for the user's approval, and the visual app shows the same records.
3. **Free AI for anyone,** including judges, with no key and no login; bring-your-own-key stays optional.
4. **Discover and verify any conforming site**, not only ours: by pasted URL, from the official directory (`agentic_websites.md`), and from NANDA Index if its API works.
   - A consent card comes before any contact.
   - W3GENT validates the site, shows a graph of its agents, partners and actions, and runs a live browser test with a step-by-step trace.
   - Failures are distinct and honest: blocked by CORS, bad manifest, wrong network name, consent denied, over budget.
5. **Connect and export.** Choose which sites may call which. W3GENT exports what the developer pastes into their own site: `links.json` entries, `allowed_peers`, and the line for the provider's allowed-callers list.
6. **Reuse.** A capability a provider allows becomes a hosted share link and an embeddable iframe that works on a third-party page. Reads show the provider's live data; writes open the provider's own window. The owner of the share can revoke it, and revoked links stop working.
7. **Watch, notify, act.**
   - A watch on a declared public condition (first case: a VoltParts part in stock) is checked on a schedule by Cloudflare, even when every W3GENT tab is closed.
   - When the condition becomes true, the user gets exactly one browser push notification.
   - Opening it rechecks the condition. The user approves the provider's action in the provider's window and sees the provider's stored receipt. Cancel changes nothing.
8. **One activity timeline:** every check, consent decision, agent and tool call, action and receipt, with keys and personal data removed.
9. **Community pieces others can adopt** (Apache-2.0): the capability/watch/reuse declaration schemas, a small provider helper to publish a watchable feed, and the embed snippet. Propose the watch declaration as a spec §7 extension in the repo's Ideas discussions.
10. **Submission artifacts:** a public repo, README with judge instructions, screenshots, and a public YouTube video under 2 minutes narrated by the owner. Live from submission through 18 Jan 2027, 17:00 PT.

## 3. Non-goals for this release (kept as product roadmap)

- Logins and accounts (they come after the hackathon).
- Automatic agentification of client websites (future scope, doc 09). The data model leaves room for it: an agentified client site is just another site record. If every hackathon gate passes before the deadline, the owner wants work on an agentify workspace to start; it is not part of the submission unless the owner decides so then.
- A full visual network editor (this release has a read-only graph plus connection settings).
- Neuro SAN Studio round trips, multiple notification channels beyond push and optional email, combined watch conditions, SDK packages beyond the community pieces, payments.
- Moving off Vercel + Cloudflare.

## 4. Anti-goals (a failure even if it "works")

- Showing success, availability or a receipt that the provider didn't actually return. An unknown outcome must say "unknown".
- A key, the NVIDIA secret, private context or personal data reaching a peer site, a log, a trace, a manifest or a watch worker.
- A backend fetch dressed up as a browser interoperability result.
- Contacting a third-party origin before the user consents.
- Controls that look functional but aren't built. Unfinished features are absent or labeled as planned.
- One browser reading or changing another browser's watches, shares or activity.
- Presenting W3GENT as three separate tools.
- Breaking the live provider sites or rewriting their records.

## 5. Constraints and facts (checked 23 Nov)

- **Spec:** the organizers confirmed (GitHub discussion #54) that Stage One accepts Profile 0.2 or 0.3; they're effectively identical. Unknown manifest fields and `.well-known` files are allowed. A same-origin, publisher-funded default router is acceptable. The docs' historical-pin requirement (HA-15) is satisfied by citing this ruling and testing against 0.3.
- **Runtime:** Cognizant's `skills/agentify-website/runtime`, pinned at agentic-web commit `e34299792cb85f6eb27fed896fdedf65880b458b` (the same pin as the provider sites; nsdeploy `53a787c` plus Cognizant's documented edits).
  - It provides `website_*` tools from `actions.agentTools`, consent cards, partner reads in a partner-origin frame, partner writes in the partner's own window, CRUSE forms and the BYOK settings panel.
  - It refuses keyless calls unless patched (the providers' `patch-foundation.mjs` shows how).
  - Upstream issue #63 lists known runtime gaps: peer-policy enforcement, turn deadlines, `credentials: "omit"` on probes, 429 propagation. W3GENT's patches must cover any of these that its tests hit.
- **Providers (live):** VoltParts (`voltparts-agentic.vercel.app`, network `parts_supply`) and Mendwell (`mendwell-agentic.vercel.app`) run on Vercel + Workers + D1.
  - Shared reads: catalog, stock, services, slots.
  - Shared writes: `reserve_part` and `book_appointment`, each in the provider's own window.
  - Public stock feed: `https://voltparts-agentic.vercel.app/api/public/availability.json`, with per-SKU `stock`, `price`, `revision` and `updatedAt`, CORS `*`.
  - Writes accept only origins listed in each site's `public/bridge/callers.js` (currently only each other).
- **Browser vs server:** browser agents are tab-scoped. Watches run in the hosted Worker and only read declared public feeds; the Worker never runs agents and never holds a user key.
- **NVIDIA's API has no browser CORS,** so free AI goes through W3GENT's own same-origin endpoint, as on the providers.
- **No logins:** each browser gets a workspace identified by a random secret in an httpOnly, Secure, SameSite=Lax cookie. Every API route scopes data to it.
- **Licensing:** Apache-2.0 for the whole repo now. After the hackathon the core moves to FSL-1.1-Apache-2.0; `community/` stays Apache-2.0. The vendored runtime keeps its own Apache-2.0 license and notices.
- **Design:** the landing page follows the owner's Master Design Handoff v2 (tokens `#0A0D11` / `#FFF5E4` / `#E94A23`, Geist + IBM Plex Mono, CTA always "Launch Studio"). The app uses the same tokens and fonts. Target WCAG 2.2 AA, 375 px+.
- **Windows dev:** CRLF line endings break naive patch anchors (upstream issue #70); build scripts must normalize line endings, as the providers' `build-local.mjs` does.

## 6. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | Grow the existing Next.js landing app (`web/`) into the whole product on Vercel at one origin. Add one Cloudflare Worker + D1 for state, scheduled watch checks, push and free AI, reached through the site's own `/api`, as the providers do. Use the pinned official runtime with tested build-time patches. | Reuses the working stack, deploy and rollback patterns. Tied to Vercel + Cloudflare, which the owner already runs. |
| 2 | Rebuild as one static site on Cloudflare Pages + Worker | One platform, but redoes the finished landing and 3D work and splits from the providers' setup. |
| 3 | The docs' original stack: React SPA + Fastify + Postgres + Redis/BullMQ on a Node host | Conventional, but three new services to run and pay for, nothing reused. Cron Workers already give durable scheduled checks. |

The owner chose 1 (23 Nov). Writing our own runtime was ruled out for now: the pinned runtime with documented patches is how the providers already pass conformance, and judges know its behavior.

## 7. Design

### 7.1 Repository

The current repo (`C:\W3GENT`) becomes the W3GENT monorepo:

```
web/            Next.js 15 site + app (landing at /, app at /app, agent files and runtime at the root)
worker/         Cloudflare Worker "w3gent-api" + D1 "w3gent" (API, cron watch checks, push, free AI)
community/      Apache-2.0 pieces: schemas, provider helper, embed snippet (own LICENSE)
provider-sites/ VoltParts + Mendwell (existing; additive changes only, see 7.12)
nvidia-relay/   existing BYOK relay for NVIDIA
docs/           design docs, plans, evidence (docs/evidence/), conformance report
assets/         source assets; large binaries stay out of git (see 9)
```

Root files: `LICENSE` (Apache-2.0), `NOTICE`, `README.md`, `SECURITY.md`, `CONTRIBUTING.md` with a short contributor licence agreement (so the later FSL switch is possible), CI workflow.

### 7.2 One origin, two faces

`https://w3gent.vercel.app`:
- `/`: the existing landing page. "Launch Studio" points to `/app`.
- `/app/...`: the product app.
- `/embed/:token`: embeddable capability views.
- `/agent-manifest.json`, `/w3gent.network.json`, `/links.json`, `/runtime/...`, `/site-actions.js`, `/bridge/...`: the public agentic-site files.
- `/.well-known/w3gent.json`: W3GENT's own extension metadata.
- `/api/...`: Next.js route handlers that forward to the Worker with a server-side `BACKEND_AUTH` secret (same pattern as the providers). The browser never talks to the Worker directly.

The public agent files must still serve when the Worker is down. App features that need it show an honest "backend unavailable" state.

### 7.3 Records (D1)

One shared set of records used by the visual app, the agents, embeds and the worker:

| Record | Holds |
|---|---|
| `workspace` | id, a hash of the cookie secret, created/last-seen, quotas used |
| `site` | origin, network URL, manifest/network snapshot hash, fetched-at, status (`declared` / `tested` / `failed`), source (`url` / `directory` / `nanda`), NANDA id if any. Global per origin (public data), with workspace membership in a join table. Room for a future `agentified_by_w3gent` source. |
| `capability` | site, action name, effect (`read` / `write` / `irreversible`), input/output schema, executor (bridge read / provider window), allowed by provider (yes/no/unknown), watch declaration if any, version and hash |
| `connection` | workspace, from-site, to-site, allowed, last test result |
| `test_run` | workspace, target, steps, outcome, timings (sanitized) |
| `share` | workspace (owner), capability, token, allowed embedding origins, status (`active` / `revoked`), created/revoked-at |
| `watch` | workspace, capability, feed URL, field path, condition, cadence, status, last value, last source revision/time, due-at |
| `watch_event` | watch, transition (false→true), observed value, source revision/time, dedupe key |
| `push_subscription` | workspace, endpoint, keys (encrypted at rest) |
| `action_attempt` | workspace, capability, status (`proposed` / `cancelled` / `confirmed` / `failed` / `unknown`), provider reference, receipt summary |
| `activity` | workspace, kind, subject ids, sanitized detail, time |

Rules: no personal data in public records. Every query in the Worker filters by workspace except public catalog reads. Migrations are additive.

### 7.4 W3GENT's own agents

Network `w3gent` (front agent `front_coordinator`), published at `/w3gent.network.json`:

| Agent | Does | Uses |
|---|---|---|
| `front_coordinator` | Works out what the user wants (sites, capabilities, watches, activity) and delegates. Reports only real results. | specialists, `render_cruse` |
| `network_specialist` | Lists and inspects the workspace's sites, explains test results and failures, prepares connections | site/test actions; partner networks after consent |
| `capability_specialist` | Lists capabilities, prepares share/embed drafts | capability/share actions |
| `watch_specialist` | Lists watches, drafts a watch from a real declared feed, explains matches | watch actions |

Site actions (`site-actions.js`, all schema-validated; the server enforces workspace scope):

- **Reads:** `get_workspace_state`, `list_sites`, `inspect_site`, `list_capabilities`, `list_watches`, `list_activity`.
- **Drafts** (no persistent change): `prepare_connection`, `prepare_share`, `prepare_watch`.
- **Writes** (marked `irreversible` in the runtime's sense, so the runtime asks for confirmation): `save_connection`, `publish_share`, `revoke_share`, `activate_watch`, `pause_watch`.
- **Rule:** the agent may draft; only the user's confirmation in the runtime dialog or the visual form commits. The visual app calls the same `/api` endpoints.

W3GENT is also **callable by other sites.** Its bridge shares the read action `list_public_watchable` and a write `start_watch` that opens in W3GENT's own window, so another agentic site's visitor can set a watch on W3GENT after a consent card. `allowed_peers` and the bridge's allowed-callers list start with VoltParts and Mendwell. Adding more origins is a config change.

*Decisions, 26 Nov (Plan 7):*
- **Who may call:**
  - `list_public_watchable` is shared with every site (`"*"`), because it returns only what a provider's public declaration says.
  - `start_watch` is shared only with exact origins from the build setting `W3GENT_WATCH_CALLERS`, never `"*"`. On production these are Mendwell and VoltParts.
- **What a caller sends:** `{ provider, actionName?, item, field, op, value, cadence? }`. Never names, emails or chat text, and unknown keys are refused. The caller's origin comes only from the runtime's `context.callerOrigin`; it is stored on the watch as `requested_by` and shown as "Started from <host>".
- **The window** is W3GENT's own top-level page, so it has the visitor's W3GENT workspace (made there if they have none) and can ask for notification permission in the click. In order:
  1. It names the caller.
  2. It shows the draft, read fresh from the provider's declaration and feed as in §7.8.
  3. It offers "Also alert me in this browser".
  4. It asks to confirm: "Start watch" or "Cancel".

  The caller gets back only `{ ok, watchId, summary, alertsInThisBrowser, manage }`, a cancel reason, or `unknown`, which is never retried.
- **Idempotent:** starting a watch the workspace already has returns that watch (`existing: true`) and creates nothing.
- **Unlinked watches:** a watch started elsewhere links to the workspace's own site and capability records when they exist. Otherwise its alert points to the provider's site, and to Discover so the person can act from W3GENT.
- **The public read** is limited per IP (300 a day), sends no credentials and is cached for 5 minutes.

Free AI: the manifest's default router is `/api/llm/v1`, backed by the Worker with the owner's NVIDIA key (same model and limits pattern as the providers: per IP, per day, per site, `max_tokens` capped). A partner network loaded by W3GENT runs on W3GENT's router and step limits (spec §4). BYOK stays available in the runtime's settings panel.

### 7.5 The app (`/app`)

One app with a left navigation: **Overview, Discover, Sites** (graph + tests), **Capabilities, Watches, Activity, Settings, Docs**. The W3GENT agent sits in a panel on every screen and acts on the screen's records.

- **Overview:** the workspace at a glance, what needs attention, and a first-run guide: "Add a site to begin", with VoltParts and Mendwell one click away.
- **Discover:**
  - paste a URL;
  - browse the official directory (fetched from the agentic-web repo's `docs/agentic_websites.md` and cached by the Worker);
  - NANDA Index search if its documented API works, otherwise "unavailable" with no invented results.
- **Sites (site detail):**
  - provenance (URL, fetched-at, hash);
  - manifest and network viewer;
  - read-only graph of agents, partners, tools and actions, each element labeled `declared` or `tested`;
  - "Run live test" with its trace;
  - connection settings and export.
- **Capabilities:** the actions a site's bridge shares (and their effects). Create a share link or embed, with allowed embedding origins and a preview; revoke.
- **Watches:** create from a declared watchable feed (pick item, field, condition). Shows status, last value and source time, history, and the alert → recheck → approve path.
- **Activity:** the unified timeline, filterable, with redacted details.
- **Settings:** notifications (push permission, optional email), AI model settings (the runtime's panel), clear workspace data.
- **Docs:** how W3GENT works, how a site becomes watchable/reusable, the security model, real limitations.

All states are explicit: `not tested`, `working`, `needs approval`, `denied`, `failed`, `unavailable`, `unknown outcome`, `confirmed`. Nothing shows "connected" until a real test passes.

### 7.6 Discover and verify

**Import:** consent card (origin + purpose) → browser fetch of the manifest with `credentials: "omit"` → exact network-name match → network fetch → `validateNetwork` from the pinned `kernel.js` → snapshot stored (public data only) → graph.

*(Amended 24 Nov for spec 0.3.)* The manifest's network file may be an absolute URL on another origin (§3.2 step 6). That origin gets its own consent card before it is contacted. A redirect is never followed silently: the browser hides its destination until it is followed, so the card says so, and the answer is never remembered (§5: a cross-origin redirect is a new destination). Where each file actually came from is recorded with the import.

Each failure is distinct and visible:
- `blocked_by_cors` (from the browser fetch error; a server-side fetch must never turn it green);
- `manifest_invalid`;
- `network_not_found` (no near-miss matching);
- `network_invalid`;
- `consent_denied` (no request sent);
- `https_required`.

**Live test:** after consent, load the site as a peer in W3GENT's runtime and send a short probe question through `network_specialist`. Then, if the site shares reads, call one read through its bridge. Record each step (origin, consent, manifest fetch, network load, agent delegation, tool call, elapsed time, outcome) to the trace. Test runs count against the free-AI quota.

*(Amended 24 Nov.)* The live test hands the tested site a private-context field (`w3gent_private_probe`, with a random value) that no allow rule can name in advance. If any hop the tested site makes carries that field, the test fails as `private_context_leak`. This covers the MVP §6 check that private context is absent at the peer unless a named field is explicitly allowed.

**Export:** given "my site X should call site Y", generate:
- X's `links.json` entry;
- X's `allowed_peers` addition;
- the note for Y's owner to add X to Y's allowed callers if X needs writes.

The developer copies or downloads it. W3GENT never writes to anyone's site.

### 7.7 Reuse: share links and embeds

**Who may share what: the provider decides, in its own public files.** *(Owner delegated this; my call, chosen to fit the open agentic web: no central gatekeeper, the provider stays in control.)*
- The provider's watch/capability declaration (7.8, same extension block and `/.well-known/w3gent.json`) also says, per capability, whether it may be reused and where:
  - `reuse: "none" | "read" | "write"`;
  - `embed_origins`: a list of exact host origins, or `"*"`, which is allowed for reads only.
- **No declaration** means read-only reuse of reads the bridge already shares publicly (`callerOrigins: ['*']`). Writes are never reusable without an explicit declaration.
- **Checked on every load:** W3GENT re-reads the declaration when creating a share and on every embed load, and fails closed. A provider withdraws reuse by editing its own file; no W3GENT account is needed.
- **Embedding origins:** W3GENT sets `frame-ancestors` to the intersection of the share's chosen origins and the provider's `embed_origins`.
- **The provider sees the host page:** W3GENT passes the host page's origin to the provider's window, so the provider can show "requested from <host> via W3GENT" and refuse it if it wants.
- **Verified owner (publisher):**
  - A workspace can prove it controls a site by publishing a one-time code W3GENT gives it at `/.well-known/w3gent-verify.txt`, which W3GENT checks.
  - A verified workspace can pause or revoke any share of that site's capabilities and see per-share counts.
  - Verification adds management; it never overrides the declaration.
- **The site record shows** `verified owner` or `not verified` next to every capability.

- **Share link** `/embed/:token` (also viewable full-page). It shows the provider, the capability, its effect, the destination origin, and live data from the provider's bridge read, which W3GENT calls from its own origin.
- **Writes** open the provider's own window. The provider collects details, confirms, stores the receipt, and returns a reference, which W3GENT records as an `action_attempt`.
- **Embedding on a third-party page:**
  - `<iframe src="https://w3gent.vercel.app/embed/:token" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox">`.
  - `allow-same-origin` is required: without it the embed runs with a `null` origin, and the runtime's bridge rejects that (`action-transport.js`), so it could neither read nor open a provider window as W3GENT. It is safe here because the embed's origin (W3GENT) is never the host page's origin. *(Builder-check finding; my call.)*
  - the response's `frame-ancestors` is set to the share's allowed embedding origins;
  - messages to the host page use a versioned envelope with origin and nonce checks and carry no personal data.
- **Revoked share:** the embed shows "This capability link was revoked" and performs nothing.
- **Who sees what from an embed:**
  - The embed viewer has no W3GENT workspace: the SameSite=Lax cookie isn't sent in a cross-site iframe.
  - The viewer sees their own provider reference inside the embed, kept only for that page session.
  - The share's owner sees counts per share (opened, write windows opened, confirmed, unknown), never other people's references or details.
  - The provider keeps the receipt itself. *(My call.)*
- **Testing:** prove it on a page on a separate origin (a small static test page deployed to its own Vercel project, kept in the repo).

*Decisions, 25 Nov (Plan 5):*
- **The declaration** is `<origin>/.well-known/w3gent.json` (`version: "w3gent.capabilities/v1"`, a provider block and one entry per action: `action_name`, `effect`, `reuse`, `embed_origins`, optional `watch`). That file is canonical because a server can read it alone; the manifest's `w3gent` block mirrors it, and the trust card flags a difference. The schema lives in `community/schemas/capabilities.v1.schema.json`; `reuse` replaces the provider opt-in fields of the source `capabilities.v1` draft.
- **Reuse rule:** a declared action gets its declared reuse (if its effect matches the bridge's); a declaration that doesn't list an action means none, because the provider has said what it allows; no declaration (404/410) means reads only, anywhere; an invalid or unreadable declaration means off. W3GENT never falls back to the default when a fetch fails.
- **"Shared publicly"** without a declaration means "shared with W3GENT's origin": the bridge catalog doesn't reveal `callerOrigins`, and a provider that names W3GENT has agreed to W3GENT's calls. The declaration narrows this.
- **The host page** is learned from the embed snippet's `hello` message (a browser-checked origin and a nonce) or `location.ancestorOrigins`, never from text the host sends. A write passes it to the provider as `requested_from` only when known.
- **Action attempts** are stored only in the viewer's own workspace, when they open a share full-page with their cookie. A framed embed has no workspace; the share's owner sees counts only.

### 7.8 Watches

**Declaring a watchable feed.** A provider declares a watchable feed in an extension block, allowed as an unknown manifest field per #54, mirrored at `/.well-known/w3gent.json`:
- feed URL;
- item key;
- safe fields and their types;
- minimum poll interval;
- the follow-up action name.

The schema lives in `community/schemas/watch-condition.v1.schema.json` and `capabilities.v1.schema.json` (adapted from `assets/docs/W3GENT/schemas/`). A site with no declaration can't be watched; W3GENT says so.

**Creating a watch:** pick a declared feed and item, a field and a condition (for this release: comparisons `>`, `>=`, `==`, `<=`, `<` on one numeric field, e.g. `stock > 0`). Choose a cadence of at least the provider's minimum and at least 1 minute. The draft shows exactly what is monitored and which action will be offered on a match. Activating it needs confirmation.

**Checking (Worker Cron Trigger, every minute):**
- select due watches;
- fetch each feed once per run, with SSRF protection: HTTPS only, no private/loopback/link-local IPs, the redirect target rechecked, a size cap and a timeout;
- evaluate the condition and store the value plus the source revision/time;
- create a `watch_event` only on a false→true transition, deduplicated by watch + source revision, so restarts and repeat polls don't alert twice;
- back off on errors and mark stale data as stale.

**Notifying:** one Web Push per new event (VAPID keys as Worker secrets; payload encryption via WebCrypto in the Worker), plus optional email when the user added an address for that watch. The notification says what changed and when; it does not reserve anything.

**Acting:** the notification opens `/app/watches/:id/event/:eid`:
- a fresh recheck of the feed in the browser;
- if the condition is no longer true: "This changed since the alert", with nothing offered;
- if it is still true: the review, then the provider's own window for the follow-up action, then the provider's receipt reference saved as `action_attempt`;
- cancel leaves everything unchanged;
- a lost connection after the window opened is recorded as `unknown` with a "check with the provider" path, never retried automatically.

*Decisions, 25 Nov (Plan 6):*
- **The feed** is declared in the provider's reuse declaration (`watch` on a read capability, Plan 5) and must be on the provider's own origin. It is JSON (an array of items, or `{ items, revision?, updatedAt? }`, at most 256 KB); an item's source revision is its own `revision` or the feed's, and its source time its own `updatedAt` or the feed's.
- **Baseline:** activating a watch reads the feed once and records whether the condition is true now; alerts fire only on a later false→true transition. The draft says so when it's already true.
- **Stale** means W3GENT hasn't had a good read for three cadences. It isn't the provider's update time, which for a stock feed changes only when stock does; both are shown. Errors back off (cadence × 2ⁿ, at most an hour) and never create an event.
- **Pushes** wait in a queue (events not yet pushed) and go out a few per minute, within a free Worker's subrequest and CPU budget. The VAPID subject is `https://w3gent.vercel.app` (no email address). Every event also shows in the app, push or not.
- **Email is deferred:** sending to any address needs a sending domain W3GENT doesn't have yet (`w3gent.vercel.app` is Vercel's).
- **The daily recheck** re-reads each watched site's declaration and marks a watch `withdrawn` when the provider takes the feed away.
- **The story:** agents need not be chatbots. A watch is an agent that works while you're away and asks before it acts.

### 7.9 Security and privacy

- **Consent:** before every third-party contact (manifest, network, bridge, MCP), naming the origin and purpose; remembered per origin for the session only.
- **Keys:** the NVIDIA key and VAPID private key are Worker secrets; `BACKEND_AUTH` is a Vercel env var. A BYOK key stays in the browser and goes only to the chosen router. Private context is deny-by-default across sites.
- **Workspace isolation:**
  - the workspace secret travels only in the httpOnly cookie;
  - server-side checks on every route;
  - share tokens are unguessable and identify a public share, not a credential;
  - rate limits per workspace and per IP on writes, tests and AI.
- **CSP:** restrictive (only self, the provider origins for bridge frames/windows, and the routers used), `frame-ancestors 'none'` everywhere except `/embed/*`. No third-party analytics.
- **Execution bounds:** composition depth, agent invocations, remote calls and turn time are enforced (patch the runtime where #63's gaps would otherwise let a turn exceed them).
- **Logs and activity:** no prompts, keys, personal data or provider form contents.

### 7.10 Tests and evidence

- **Node tests:**
  - every site action (validation, scope, denial);
  - the Worker API (isolation, rate limits, SSRF guard, dedupe across restarts, stale handling);
  - the condition evaluator;
  - the export generator;
  - the runtime patches (each fails the build if its anchor is missing).
- **Browser tests (Playwright):**
  - the MVP §6 checks on W3GENT itself, including: invalid network, cycle, over budget, denied origin, key never sent to a peer, private context absent at the peer;
  - import success and each failure;
  - consent deny sends nothing;
  - a live test against VoltParts;
  - the embed on the separate-origin test page and revocation;
  - the full watch flow with a scripted stock change against **local copies** of VoltParts and Mendwell (`wrangler dev` with local D1, served on distinct loopback origins, test-only admin credentials). Production is checked with an owner-run pass: a real admin stock change, a real booking and a recorded screen capture. Production test bookings are left in place and labeled demo, as the providers already do. No test secrets in CI, and no test-only endpoints on production providers. *(Builder-check finding; my call.)*;
  - cancel and stale paths.
  - A deterministic mock router is allowed for tests only.
- **Other checks:** Cognizant's `check_partner.mjs` in both directions (W3GENT ↔ VoltParts/Mendwell), plus a live smoke script against production URLs.
- **Evidence:** saved in `docs/evidence/` (redacted screenshots, test output, commit), a `docs/conformance-report.md`, and `TRACK_H_STATUS.md` from the template, with HA/H/FP gates mapped to these tests.

### 7.11 Hackathon gates

The companion docs' gates still apply (H-01–H-21, HA-01–HA-18, FP-01–FP-10), with these substitutions:
- "Provider A (workshops)" is **VoltParts** (parts, stock feed, `reserve_part`).
- "Provider B (events)" is **Mendwell** (repair slots, `book_appointment`).
- The workshop seats condition becomes a part's `stock > 0`.
- HA-15 is met by the #54 ruling plus tests against 0.3.

The demo story itself is chosen after the product is built (owner's decision).

### 7.12 Changes to the provider sites (additive only)

1. Add `https://w3gent.vercel.app` to both sites' `public/bridge/callers.js` (write origins) and `allowed_peers`, so W3GENT and its embeds can read and open bookings.
2. VoltParts: add the declaration (manifest extension block plus `/.well-known/w3gent.json`):
   - the watch declaration for its existing availability feed, with the follow-up action `reserve_part`;
   - reuse: `get_part_availability` as read, with `embed_origins` set to `"*"`;
   - `reserve_part` as write, limited to the separate-origin embed test page and W3GENT;
   - Mendwell declares `book_appointment` the same way.
3. **Mendwell calls W3GENT** *(owner delegated; my call)*. Add W3GENT's `w3gent` network as a partner in Mendwell's agent network (`links.json`, `allowed_peers`, and a short instruction).
   - Scenario: when a visitor needs a part VoltParts doesn't have in stock, Mendwell offers "tell me when it arrives". After a consent card it calls W3GENT, which sets the watch in W3GENT's own window.
   - This proves W3GENT is callable by other sites, not only a caller. W3GENT's bridge must allow Mendwell's origin for `start_watch`.
   - It is tested both ways with `check_partner.mjs` and in a browser.
   - *(26 Nov, Plan 7)* Mendwell changes only its site, with no Worker, D1 or record changes:
     - its network file gets the partner tool `https://w3gent.vercel.app/w3gent`, its label and the offer instruction;
     - its page and `/bridge` CSP add `https://w3gent.vercel.app` to `connect-src` and `frame-src`, so its runtime can read W3GENT's files and frame W3GENT's bridge.

     Its `allowed_peers` already has W3GENT. W3GENT's list of who may call `start_watch` is a build-time config (`W3GENT_WATCH_CALLERS`).
4. Deploy in the providers' documented order (migrations → Workers → sites, preview → promote), with smoke tests before and after. No record changes.

### 7.13 Open and trusted: the initiative's priorities (amendment, 24 Nov)

The owner shared the initiative's own text (worldwideagenticweb.org and spec 0.3, 18 Nov 2026) and asked for these to be built first. Its themes are:
- discovery that no single platform controls;
- businesses of every size represented;
- consumers comparing beyond one ecosystem;
- safety through identity, authorization and accountability.

W3GENT must serve them without becoming the gatekeeper it warns about.

**Trust (next plan):**
- **Trust card** on every site record. Every line comes from the site's own public files or from W3GENT's own observation, labeled as which:
  - who operates it: `verified owner` (via the one-time code at `/.well-known/w3gent-verify.txt`, moved here from 7.7) or `not verified`;
  - what it can do: reads, writes, irreversible actions, MCP servers, coded tools;
  - whom it may contact: `allowed_peers` and peer links;
  - which private fields it lets cross (`allow` rules);
  - where its files came from;
  - its content hashes, and when it was last checked.
- **What changed:** re-importing a changed site shows exactly what changed before it can be tested again: agents, partners, actions, allow rules or peers added or removed. Spec §7 suggests this ("re-consent when published artifacts change").
- **Conformance report per site:** the seven MVP §6 checks, each one `passed`, `failed` (with evidence) or `not observable from outside`. The last is said plainly and never shown as passed. Each test gets a shareable, read-only report page.
- **Model compatibility:** a manifest or network may declare required or tested models or capabilities (spec 0.3 §3.2 step 3). The trust card shows any such declaration, and the live test warns before running on a model outside it.
- **A2A Agent Card:** when an imported site publishes one at its origin, it is shown, read only, as the site's own claim about itself. W3GENT doesn't publish a card of its own until it serves A2A: a card with no A2A endpoint behind it would mislead A2A clients. *(Builder ruling, 24 Nov.)*

**Open discovery (the plan after):**
- **One open index** of agentic sites from the official directory, NANDA Index and sites people list. Anyone can list a site. It's shown publicly once its owner verifies it and W3GENT's checks pass.
- **Neutral, published ordering:** no paid placement, ever.
  - The ordering rules are public in Docs.
  - Each result says why it's there: its source, whether it's verified, and its last test.
  - Ties are random per visitor, so no site is always first.
- **Open export:** the index is a public `index.json` (CORS, CC0 data), so other agents and directories can use it without W3GENT.
- **Compare:** one question sent to several sites, each after consent, with the answers shown side by side with their sources.
- **List your business:** paste a site, get a readiness checklist (what's missing for it to be an agentic site), and list it once it's ready. This is the light end of agentification; §3 keeps full agentification as future work.
- **Partner resources:**
  - Mozilla's Otari as a router choice in AI model settings. It's OpenAI-compatible. If Otari doesn't allow browser CORS, W3GENT forwards only the visitor's own key, following spec §4's caller-site BYOK proxy rule.
  - Registering sites in NANDA Index if its API allows that; otherwise a guide.

*Decisions, 25 Nov (Plan 4):*
- **No ranking at all.** The order is a seeded shuffle per visitor, kept across visits, with a "Shuffle again" button. Filters only remove entries. This replaces "ties are random": there is no score to tie on.
- **NANDA is a cross-reference, not a source.** NANDA Index lists agents of every kind (A2A cards, AI catalogs), not only agentic websites, so W3GENT marks index entries that are also in NANDA (from its public `/api/v1/index`) instead of republishing it. Registering needs a NANDA account and email or DNS TXT proof (checked 24 Nov), which only the owner can do, so W3GENT publishes a guide.
- **A public listing needs server-side evidence.** The Worker re-reads the owner's verification file and checks the site's files (public, valid JSON, CORS, front agent, two agents) through the safe fetch. A daily Cron Trigger rechecks listings and hides one whose code is gone or whose files fail twice. Browser test results stay labeled as reported by a browser.
- **Otari is already in place.** W3GENT's manifest sets `byok_router: https://api.otari.ai/api/v1`, the runtime's AI settings panel lists Otari, and `api.otari.ai` answers CORS `*` (checked 24 Nov). So no proxy is needed.

### 7.14 Interop with WebAgentica (amendment, 26 Nov)

WebAgentica (MIT Media Lab's Project NANDA and USI, Apache-2.0, `github.com/projnanda/webagentica`) proposes signed agent packages that a site publishes and the visitor runs in their own runtime. It lists NANDA-based discovery, independent evaluators and persistent agents as future work. W3GENT supplies discovery and evaluation for those packages. It implements against WebAgentica's published specs, copies none of its code, and runs no packages.

- **Supported format, fail closed:** `agent.pkg` `spec_version` `0.1`, with integrity format `agent.pkg-integrity-v0.1` and signature format `agent.pkg-signature-v0.1` (Ed25519). Any other version is refused (`package_version_unsupported`).
- **Reading.** W3GENT's server reads the site's home page and same-origin `<link rel="agent-package">` packages, after a consent card naming the origin. The server does this because publishers such as WebAir send no CORS. It never follows a link to another origin. It applies the archive rules (stored ZIP only, safe paths) and its own size limits (4 MiB per archive).
- **Verification.**
  - Every member is re-hashed against `integrity.json`, which must be canonical JSON (RFC 8785).
  - The digest is SHA-256 of that canonical statement.
  - The Ed25519 signature covers `"Agent Package v0.1 publisher signature" || 0x00 || JCS(integrity)`, and the embedded key must match its fingerprint.
  - The statuses are `verified`, `unsigned`, `invalid` (with a stable reason) and `unavailable`.
- **Trust words.** A signature proves who signed these exact files, not that the publisher is who it says or that the agent is safe. The publisher's name is shown as the package's own claim.
- **What's shown:**
  - the package's identity;
  - what it asks for (permissions with their kinds and whether each is required);
  - its tools (read or write, and where they connect);
  - its budget upper bounds;
  - the model capabilities it needs;
  - its digest, archive hash and signer fingerprint.
- **The signed index.** W3GENT publishes `/index.agents.json`, an `org.webagents:agent-index-v0` document inside an `org.webagents:signed-document-v0` envelope, signed with W3GENT's own Ed25519 key. The public key is at `/index.agents.pub.pem` with its fingerprint in Docs. Entries are only verified packages of sites in W3GENT's public listing, in neutral order. The version grows whenever the entries change and stays the same, with the same `issued_at`, otherwise. Like every index, it is metadata, never authority.
- **The audit trail.** W3GENT's activity becomes hash-linked: each record's hash includes the one before, and a verify route recomputes the chain. It is W3GENT's own record, not a third-party attestation.
- **"At most."** Before a live test or Compare, W3GENT says what the pinned runtime allows per message: 24 agent calls, 4 partner calls (1 per partner site) and 90 seconds.
- **Credits and independence.** Docs and the README credit WebAgentica. W3GENT says it "reads" their packages and publishes an index in their format, and never says "official" or "partnered". Concepts such as signed packages, run plans and "requirements are not permissions" are credited to them.

### 7.15 Owner value, inbox, receipts and operations (amendment, 1 Dec)

Built in O2 (`docs/superpowers/plans/2026-12-01-w3gent-o2-owner-analytics-watcher.md`), with the owner workspace design (`2026-12-01-w3gent-owner-workspace-design.md`) and the Worker and provider tasks of the D1 plan.
- **Privacy floor.** Every number an owner sees that comes from watchers is a count of distinct workspaces; under 3 it is hidden ("fewer than 3"), and an item with fewer than 3 watchers isn't named. Demand is per origin, so it is shown only for sites at the root of their origin.
- **Demand keys.** A verified owner can create one key per site (`w3dk_…`, shown once, stored hashed) so their own server reads the same counts from `/api/public/demand`. It stops working when the verification fails, the base changes or a new key replaces it.
- **Receipt check links.** A provider's window may return a `verifyUrl` on its own origin. W3GENT reads it from its server (SSRF guard, 8 s, 4 KB) and stores only the reference, a status word and the time. VoltParts and Mendwell answer status only, with a token derived from the receipt's own proof.
- **Receipt evidence.** An alert's attempt keeps what was true when the visitor confirmed: the value, revision and source time from the browser's recheck, and the hash of the provider's declaration.
- **What a call is.** Through W3GENT: a share link or embed run of a read action, and a write outcome from a share link, an embed or an alert. Watch starts and alerts aren't calls. Calls are kept as daily totals per site base, caller, action, channel and outcome, for 90 days, counted from O2's deploy.
- **Site events and owner alerts.** An hourly pass (minute 47 of the every-minute cron) re-checks every verified site's files, oldest first and within the free plan's subrequest budget, and records site events: a check that started failing, files that changed, a waiting milestone (3, 10, 25, 50, 100), a new calling site. A verified owner gets at most one push per site per day bundling them, and can turn it off per site. Analytics are per site and shared by every workspace that verified it; keys, alerts and dashboards are per workspace.
- **Drift Guard.** A watch saves the hashes of the provider's manifest, network file and declaration when it starts. On an alert, the browser compares them before the provider's window can open; a change, or files it can't read, needs the visitor's "I've reviewed these changes".
- **The installable app.** A web app manifest and icons, and a service worker that caches exactly the offline page and one icon (this reverses Plan 6's "caches nothing" for those two files only) and never an API answer.
- **Measurement.** Daily totals in `product_stats`, written by the routes that see each event. No third-party analytics and no public route.
- **Operations.** An owner-only console runs as a separate Worker, `w3gent-ops`, on its own `workers.dev` address behind Cloudflare Access. The Worker checks Access's signed token on every request and refuses by default. It shows growth, system health and abuse counts, and records three actions: hide a listing, pause a site's call hook, revoke a public dashboard or share. It never shows secrets, push endpoints or anything a person typed.

## 8. Decided by the owner (23 Nov)

- Keep the whole product scope and present W3GENT as one whole; the hackathon is a milestone.
- Option 1 architecture; Vercel + Cloudflare; address `w3gent.vercel.app`, may move to a custom domain later.
- No logins for the hackathon release; accounts come after.
- Developer connecting agentic websites is the first user.
- Client agentification stays future, with room in the design; start it if the hackathon gates finish early.
- Apache-2.0 now, FSL core after the hackathon.
- Demo story decided after W3GENT is built.
- Delegated to me, decided for the open agentic web: providers control reuse through their own public declaration, with optional verified ownership for management (7.7); Mendwell calls W3GENT to set watches (7.12).
- Also after W3GENT is live: add W3GENT to the official `docs/agentic_websites.md` list by pull request (owner sends it).
- 24 Nov: build the initiative's priorities (7.13) first: trust next, then open discovery, before reuse and watches.

## 9. Left to the builder

- Library choices inside the stack: graph rendering (e.g. React Flow), forms and validation (e.g. Zod), push encryption helper, Playwright setup.
- Exact patch set for the runtime (keyless default router, trace/consent hooks, #63 fixes as tests need them), following the providers' patch pattern.
- How the trace hooks attach to the runtime's events (extend via patches if the runtime lacks an event API).
- D1 schema details, indexes, quotas and the exact rate-limit numbers (start from the providers' values).
- Email sending provider for optional alerts (Cloudflare's email sending if it can reach arbitrary recipients; otherwise defer email and keep push).
- Which assets go into git (keep large `.blend`/zip binaries out; GLBs the site serves stay).
- App visual design within the handoff's tokens and fonts; the landing page itself stays as built.
