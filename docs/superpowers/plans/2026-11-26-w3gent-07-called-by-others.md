# W3GENT Plan 7: Called by others Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** W3GENT can be called by other agentic sites, not only call them.
- Another site's agent can ask W3GENT what a provider lets people watch (`list_public_watchable`).
- It can ask W3GENT to start a watch (`start_watch`). The watch is set in W3GENT's own window, after the visitor confirms there.
- Mendwell does this on production. When a part a visitor needs is out of stock at VoltParts, Mendwell's agent offers "W3GENT can tell you when it's back". After the consent card, W3GENT's window opens, the visitor confirms, and Mendwell's chat gets only the watch reference.
- The watch then behaves like any Plan 6 watch: server checks with every tab closed, one alert, a recheck, and acting in the provider's own window.

**Architecture:**
- **W3GENT's bridge shares two actions.** Today `web/public/bridge/` shares nothing. A new `bridge/bridge-actions.js` registers:
  - **`list_public_watchable`:** a read for every site (`"*"`), because it returns only what a provider's public declaration says. It runs in the hidden bridge frame and calls a new public Worker route.
  - **`start_watch`:** a write limited to exact caller origins (Mendwell and VoltParts on production), with `confirmsInWindow: true`. The runtime opens it in W3GENT's own window. That is a top-level W3GENT page, so it has the visitor's own W3GENT workspace cookie and can ask for notification permission.
- **The Worker** gets the public route `GET /public/watchable` and the workspace routes `POST /watches/external/draft` and `POST /watches/external`.
  - They re-read the provider's declaration and feed exactly as Plan 6's draft and activation do; the shared code is refactored, not copied.
  - No browser import or capability record is needed. A watch started this way links to the workspace's own site and capability records when they exist, and is otherwise "not linked yet".
- **W3GENT's agents** work in both places:
  - on W3GENT's own page, with the site actions;
  - inside a caller's page, with only the two bridge actions.
- **Mendwell** adds `https://w3gent.vercel.app/w3gent` as a partner tool with a short instruction. Only the site changes: no Worker, D1 or record changes.

**Tech Stack:** As Plans 1–6. No new dependencies. The pinned Cognizant runtime's bridge and window transport (`runtime/action-transport.js`, `runtime/action-bridge.js`), unmodified.

**Spec:** `docs/superpowers/specs/2026-11-23-w3gent-design.md`:
- §7.4 (W3GENT is callable by other sites);
- §7.12.3–4 (Mendwell calls W3GENT; provider deploy order);
- §7.8 (watches, as built in Plan 6);
- §7.9, §7.10.

The runtime's rules for being called are in `web/.official/skills/agentify-website/references/linking.md`, "Let other sites call this site". It builds on Plan 6 (watch-core, `resolve`/`create` in `worker/src/watches.js`, push-client, the alert page; ledger `docs/evidence/plan-06/ledger.md`). Requirements: §7.4's callable bridge; H-13/HA-13 (the same watch across the app, the alert and activity); H-15/HA-14 (origin allowlists, write approvals, nothing private to partners). Checklist: `docs/superpowers/plans/PRIORITIES.md`, "Later plans → Plan 7", plus the minors folded in below.

## Global Constraints

- **Plans 1–6 still hold.** The branch is `feat/w3gent-called-by-others`, cut from `main` at `95b9aaf`. Commits are authored as `shaiksameer5861@gmail.com`.
- **Who may call:**
  - `list_public_watchable`: `callerOrigins: ["*"]`.
  - `start_watch`: `callerOrigins` = `PARTNER_WATCH_ORIGINS` from `web/public/bridge/callers.js`. Those are exact origins, never `"*"`. On production they are `["https://mendwell-agentic.vercel.app", "https://voltparts-agentic.vercel.app"]`.
  - `callers.js` is written by `web/agent/build-agent.mjs` from env `W3GENT_WATCH_CALLERS`: a comma list with the production default above, where every entry must pass `exactOrigin` (https; loopback http only when `W3GENT_ORIGIN` is loopback). Adding a caller is a config change.
- **What a caller sends to `start_watch`:** `{ provider, actionName?, item, field, op, value, cadence? }`.
  - `provider` is an exact origin (≤ 200 chars); `actionName` matches `^[a-z][a-z0-9_]{0,63}$`; `item` is a string of 1–100 chars; `op` is one of `gt|gte|equals|lte|lt`; `value` is a finite number; `cadence` is one of `60|300|900|3600`, default `300`.
  - Unknown keys are refused. Never names, emails, chat text or ids: the action's description says not to send them.
- **The caller's origin** is taken only from the runtime's `context.callerOrigin`, never from arguments. It is stored on the watch as `requested_by` and shown as a host ("Started from mendwell-agentic.vercel.app").
- **What may be watched** is unchanged from Plan 6:
  - the action must have a `watch` block in the provider's declaration, with reuse basis `declared` and effect `read`;
  - the feed is on the provider's origin;
  - the field is a numeric safe field;
  - the cadence is ≥ `min_poll_interval_seconds`;
  - the baseline is set at activation.
  - For `start_watch` the action is the declaration's only watchable action for that provider, or the caller's choice from `list_public_watchable`'s `actionName`.
- **The window** (exact copy where quoted):
  1. The heading is "Watch with W3GENT". The intro is "The assistant on <caller host> asked W3GENT to watch this for you. W3GENT's server checks <provider>'s public feed <cadence words>, even when every tab is closed, and alerts you once when it becomes true. Nothing is reserved."
  2. It shows the draft: what is checked, the current value and source time, and the baseline line when it's already true (Plan 6 copy).
  3. A notifications line shows when push is supported:
     - it's a checkbox "Also alert me in this browser", ticked by default, when push is off;
     - it says "Alerts are on in this browser." when push is on;
     - it says "Alerts will show on W3GENT's Watches page." when push is unsupported or denied.
  4. The buttons are "Start watch" and "Cancel".
  5. After success it shows "Watch started", the watch's description and the link "Manage on W3GENT" (`/app/watches/<id>`). It holds for `HOLD_MS` 15000 or until Close, then answers the caller.
- **What goes back to the caller** (exact shape):
  - success: `{ ok: true, watchId, summary, alertsInThisBrowser: boolean, manage: "<W3GENT origin>/app/watches/<id>" }`;
  - cancel: `{ ok: false, reason: "The visitor cancelled in W3GENT's window. No watch was started." }`;
  - a refusal before any form: `{ ok: false, reason: <reasonSentence> }`;
  - a lost answer: `{ ok: false, outcome: "unknown", reason: "We couldn't confirm whether the watch started. Don't retry; open W3GENT's Watches page to check." }`, never retried.
  - It never returns feed URLs, workspace ids or push details.
- **Idempotent start:** if the workspace already has a watch that isn't deleted, with the same origin, action, item, field, op and value, `POST /watches/external` returns it with `existing: true` and creates nothing. The window then says "You already watch this." and answers success with the existing id.
- **Workspace in the window:** the window ensures the workspace (two `POST /api/workspace/ensure` calls, as `useWorkspace` does). If it is still `pending`, it refuses with "W3GENT needs a first-party cookie to keep your watch. Allow cookies for w3gent.vercel.app, then try again." before any form.
- **Unlinked watches** (started elsewhere, with no matching site or capability in the workspace) store `site_id` and `capability_id` as `''` and come out of the API as `null`.
  - The alert page offers no W3GENT-side action for them. It says "To act, open <provider> (link to the provider's origin), or add <provider> on Discover and read its capabilities to act from here."
  - Activation links them automatically when matching records exist.
- **Public route limits:** `GET /public/watchable` is per IP, `IP_WATCHABLE_READS_DAY` 300, then 429 `rate_limited`. It allows no cookie or credentials and is cached for 300 s (`Cache-Control: public, max-age=300`).
- **New failure reasons** (exact): `caller_not_allowed` (403, the window's caller isn't in `PARTNER_WATCH_ORIGINS`, checked again in `execute`), `invalid_origin` (400), `workspace_unavailable` (the cookie case above).
- **Activity:** `watch.activated` gains `via: "<caller host>"` for started watches.
- **Free-plan budget unchanged:** the new routes make at most two outbound fetches (the declaration and the feed), as Plan 6's draft does.

## Review Focus

1. **A caller replays `start_watch`.** The model retries, or the visitor asks twice: the workspace still has one watch, and the second window says "You already watch this." Tested in Task 2 (Worker) and Task 4 (e2e).
2. **A caller sends a provider that declares nothing, an http/private origin, or an item that isn't in the feed.** The window shows the reason before any form, no watch is created, and nothing is fetched from a private address. Tested in Task 1 and Task 3.
3. **The visitor has never used W3GENT, or blocks its cookie.** A fresh workspace is created in the window; with no cookie, the window refuses with the cookie sentence and creates nothing. Tested in Task 3.
4. **Notifications are denied or unsupported in the window.** The watch is still created, the caller gets `alertsInThisBrowser: false`, and W3GENT's Watches page shows the watch. Tested in Task 3.
5. **A site that isn't an allowed caller asks for `start_watch`.** The bridge doesn't share it with that page, and `execute` refuses `caller_not_allowed` even if called. Tested in Task 2 (unit) and Task 4 (e2e from the `otherhost` fixture).

---

### Task 0: Record the decisions in the design

**Files:** Modify `docs/superpowers/specs/2026-11-23-w3gent-design.md` §7.4 and §7.12.

- [ ] **Step 1:** Under §7.4, add a dated paragraph (26 Nov, Plan 7) with the Global Constraints' decisions:
  - who may call;
  - the `start_watch` arguments;
  - the caller taken from the runtime;
  - the window and what goes back;
  - idempotent start;
  - unlinked watches;
  - the public route's limits.
- [ ] **Step 2:** Under §7.12.3, note that Mendwell's only change is its network file and that W3GENT's callers list is a build-time config.
- [ ] **Step 3: Commit** `docs: design 7.4 and 7.12 decisions for being called`.

### Task 1: The Worker routes — public watchable list and external watch start

**Files:**
- Create: `worker/migrations/0009_watch_callers.sql` (`ALTER TABLE watches ADD COLUMN requested_by TEXT;`), `worker/tests/watch-external.test.mjs`.
- Modify:
  - `worker/src/watches.js`;
  - `worker/src/index.js` (the public route goes before the workspace check, like `push/key`);
  - `worker/wrangler.toml` (var `IP_WATCHABLE_READS_DAY = "300"`).
  - Folded minors in `watches.js`:
    - drafts get a daily limit `WS_WATCH_DRAFTS_DAY` 100 (`wdraft:<day>`);
    - create counts its allowance only after the body validates;
    - pause, resume and delete count against `wwatch:<day>`;
    - a no-op pause or resume records no activity;
    - `GET /watches/:id/events/:eid` returns one event, so the alert page no longer searches the latest 50.

**Interfaces:**
- Consumes: Plan 6's `fetchDeclaration`, `reuseFor`, `parseCondition`, `validCadence`, `fetchFeed`, `readFeedItem`, `evaluate`, `describe`, `toWatch`; `hit` from `limits.js`; `exactOrigin` from `declaration.js`.
- **Produces:**
  - `resolveSource({ origin, actionName, networkUrl }, { itemValue, field, op, value, cadence }, env) → { draft, row } | Response`: the body of today's `resolve` after the capability lookup. `resolve` and the external routes both call it.
  - `GET /public/watchable?origin=<exact origin>` returns `{ ok: true, provider: { name, origin }, feeds: [{ actionName, itemKey, fields: [<numeric safe field>], cadences: [<allowed of 60,300,900,3600>], followupAction }] }`. With no declaration it returns `feeds: []`. A bad origin is 400 `invalid_origin`, an unreadable declaration is 503 `declaration_unavailable`, and an invalid one returns `feeds: []`, `basis: "declaration_invalid"`.
  - `POST /watches/external/draft` and `POST /watches/external` take the body `{ provider, actionName?, item, field, op, value, cadence, requestedBy }`, where `requestedBy` is an exact origin and the window sets it from `context.callerOrigin`.
    - They return the same `{ ok, draft }` and `{ ok, watch, existing? }` shapes as Plan 6's routes.
    - When `actionName` is missing and the declaration has exactly one watchable action, they use it. Otherwise they return 422 `not_watchable`.
  - `toWatch` adds `requestedBy` (a host or `null`) and maps `''` ids to `null`.

- [ ] **Step 1: Write the failing tests** in `watch-external.test.mjs`, using Plan 6's reuse helpers and fake feed:
  - `the public list shows only declared watchable feeds, with numeric fields and allowed cadences`;
  - `the public list refuses a non-origin and answers feeds [] for a site with no declaration`;
  - `the public list is limited per IP`;
  - `an external draft reads the declaration and the feed and needs no capability record`;
  - `an external start links to the workspace's site and capability when they exist, and is unlinked otherwise`;
  - `starting the same watch twice returns the first with existing true`;
  - `requestedBy must be an exact origin and is stored and shown as a host`;
  - `a provider on a private address is refused before any fetch`;
  - the folded minors: `drafts have a daily limit`, `an invalid create doesn't use the allowance`, `pause, resume and delete count toward the daily writes`, `a no-op pause records nothing`, `one event can be read by id`.
- [ ] **Step 2: Run** `cd worker && npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the migration, the refactor into `resolveSource`, the routes, the limits and the folded minors.
- [ ] **Step 4: Run** `cd worker && npm test`. Expected: all pass, including every Plan 6 watch test unchanged.
- [ ] **Step 5: Commit** `feat(worker): public watchable list and watches started from another site's window`.

### Task 2: W3GENT's bridge shares two actions

**Files:**
- Create:
  - `web/public/bridge/bridge-actions.js`;
  - `web/agent/callers.mjs` (`renderCallers(list, { origin }) → string`, which validates each origin and writes `export const PARTNER_WATCH_ORIGINS = [...]`);
  - `web/tests/bridge-actions.test.mjs`.
- Modify:
  - `web/agent/build-agent.mjs` (write `public/bridge/callers.js` from `W3GENT_WATCH_CALLERS` before `build_network.mjs` runs, so the bridge manifest names `bridge-actions.js`);
  - `web/agent/agent-manifest.template.json` (`agentTools` adds `list_public_watchable`, `start_watch`);
  - `web/src/server/backend.js` (`public/watchable` GET public; `watches/external/draft` and `watches/external` POST slow; `watches/:id/events/:eid` GET);
  - `web/tests/site-actions.test.mjs`: "every agentTools action is registered" now accepts a name registered by either `site-actions.js` or `bridge/bridge-actions.js`, and still fails on a name registered by neither;
  - `web/src/server/security-headers.js` (`bridgeCsp` adds `style-src 'self'` and `worker-src 'self'`; still `frame-src 'none'` and no `frame-ancestors`);
  - `web/.gitignore` (`public/bridge/callers.js` is generated);
  - `web/e2e/start-web.mjs` (`W3GENT_WATCH_CALLERS=http://127.0.0.1:8806`).

**Interfaces:**
- Consumes: Task 1's routes. The runtime calls `registerActions(x)` with `x.register({ name, description, effect, availability: "bridge", callerOrigins, inputSchema, confirmsInWindow?, execute(args, context) })`; `context.callerOrigin` is the visitor's page origin.
- **Produces:**
  - `list_public_watchable({ provider })`: effect `read`, callerOrigins `["*"]`. It returns the route's JSON, or `{ ok: false, reason }` as a sentence.
  - `start_watch(args, context)`: effect `write`, callerOrigins `PARTNER_WATCH_ORIGINS`, `confirmsInWindow: true`. Its `execute` refuses `caller_not_allowed` when `context.callerOrigin` isn't in the list, then hands over to Task 3's `StartWatch.start(args, context)`.
  - The `start_watch` description (exact): "Start a W3GENT watch on a public number a provider declares, such as a part's stock, in one call. Call list_public_watchable first and use its actionName, itemKey value, a numeric field and an allowed cadence. A W3GENT window opens where the visitor checks it and confirms, so never send names, emails or chat text. Returns only once the visitor confirms or cancels there: ok true gives the watch id and a summary; nothing is reserved."

- [ ] **Step 1: Write the failing tests:**
  - `bridge-actions.test.mjs`:
    - `the bridge shares list_public_watchable with every site and start_watch only with the listed callers`;
    - `start_watch refuses a caller that isn't listed, before any request`;
    - `start_watch refuses unknown keys and bad values before any window`;
    - `list_public_watchable sends only the provider origin`;
  - a `renderCallers` test: `callers must be exact origins, never "*", loopback only for a loopback W3GENT`;
  - `site-actions.test.mjs`: the updated registration test;
  - `headers.test.mjs`: `the bridge allows its own styles and service worker and still frames nothing`.
- [ ] **Step 2: Run** `cd web && npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Run `npm run build:agent` and check that `public/bridge/agent-manifest.json` now names `./bridge-actions.js`.
- [ ] **Step 4: Run** `cd web && npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(web): W3GENT's bridge shares list_public_watchable and start_watch`.

### Task 3: The start_watch window

**Files:**
- Create:
  - `web/src/lib/agentic/start-watch.js` (+ `.d.ts`), added to `BROWSER_MODULES` in `build-agent.mjs` so it's served at `/w3gent/start-watch.js`;
  - `web/public/bridge/start-watch-window.js` (the DOM);
  - `web/public/bridge/start-watch.css`;
  - `web/tests/start-watch.test.mjs`.
- Modify:
  - `web/agent/build-agent.mjs` (`BROWSER_MODULES` adds `start-watch.js` and `push-client.js`, so the window imports them from `/w3gent/`);
  - `web/public/bridge/bridge-actions.js` (wires Task 2's `execute` to it).

**Interfaces:**
- Consumes: Task 1's routes; `push-client.js` (`pushState`, `subscribe`); `reasons.js` (`reasonSentence`).
- **Produces:**
  - `StartWatch.start(args, context, { fetchImpl, render, win, holdMs }) → Promise<result>`, with exactly the results in Global Constraints. In order:
    1. validate the arguments;
    2. ensure the workspace;
    3. `POST /api/watches/external/draft`, refusing with the reason before any form on failure;
    4. render the form;
    5. on "Start watch", subscribe to push first when the box is ticked (inside the click), then `POST /api/watches/external`;
    6. show the done view and hold.
  - Only one submit at a time. A thrown POST is the `unknown` result and settles the window.
  - `renderStartWatch(spec, { onConfirm, onCancel })` in `start-watch-window.js`: the exact copy in Global Constraints, with labelled controls and focus on the heading. Keyboard: Enter starts the watch, Escape cancels.

- [ ] **Step 1: Write the failing tests** in `start-watch.test.mjs`, with a fake fetch, render and `win`:
  - `a fresh browser gets a workspace in the window`;
  - `no cookie refuses with the cookie sentence and creates nothing`;
  - `a provider that declares nothing, a private origin or a missing item is refused before any form`;
  - `confirm subscribes to push inside the click, then starts the watch, and answers with the id and alertsInThisBrowser`;
  - `denied or unsupported push still starts the watch, with alertsInThisBrowser false`;
  - `cancel answers the cancel sentence and starts nothing`;
  - `a lost answer is unknown and the window can't submit again`;
  - `starting a watch you already have says so and answers with the existing id`;
  - `the caller gets no feed URL, workspace id or push detail`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd web && npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(web): the start_watch window — confirm in W3GENT's own window, with alerts in this browser`.

### Task 4: W3GENT's agents when another site calls, and the cross-site e2e

**Files:**
- Modify:
  - `web/public/w3gent.hocon` (`front_coordinator`, `watch_specialist`);
  - `web/tests/conformance.test.mjs`;
  - `web/e2e/stub-router.mjs` (a `called-by` rule);
  - `web/e2e/fixture-sites.mjs` (a caller site "repairs" on port `8806`, and the same files also served on `otherhost` 8804 for the not-allowed case, with `/runtime/` served from `web/public/runtime` as for "shop");
  - `web/e2e/fixtures/sites/repairs/` (`index.html`, `agent-manifest.json`, `repairs.network.json`, `boot.js`);
  - create `web/e2e/called-by.spec.ts`.

**Interfaces:**
- Consumes: Tasks 1–3.
- **Produces:**
  - **`watch_specialist`'s added instructions** (exact intent):
    - "When another site calls W3GENT, you have only website_list_public_watchable and website_start_watch. Read what the provider lets people watch with website_list_public_watchable, then call website_start_watch only when the visitor asked to be told about a change."
    - "W3GENT's window asks the visitor to confirm. Report only the summary it returns, never claim a watch started without its id, and never send names, emails or chat text."
    - Its `tools` stay empty: website actions come from the manifest.
  - **`front_coordinator`:** "A request from another site to watch something goes to watch_specialist."
  - **The "repairs" fixture:**
    - a page that boots the pinned runtime from `/runtime/` (the boot follows `web/.official/examples/pizza_restaurant_agentified/site.js`);
    - its network's front agent has the tool `http://localhost:3100/w3gent`;
    - its `allowed_peers` is `["http://localhost:3100"]`;
    - its router is the stub router.
  - **The stub `called-by` rule:**
    1. the caller's front agent calls the partner tool with "Tell me when BAT-1 is back in stock at http://127.0.0.1:8802";
    2. W3GENT's front agent delegates to `watch_specialist`;
    3. it calls `website_list_public_watchable` `{ provider: "http://127.0.0.1:8802" }`;
    4. then `website_start_watch` `{ provider, item: "BAT-1", field: "stock", op: "gt", value: 0, cadence: 60 }`;
    5. it answers from the tool result.

- [ ] **Step 1: Write the failing tests:**
  - `conformance.test.mjs`: `agentTools has list_public_watchable and start_watch, and watch_specialist names them`;
  - `called-by.spec.ts`:
    - **`another site's agent starts a W3GENT watch in W3GENT's window`:**
      1. set the shop's stock to 0;
      2. on `http://127.0.0.1:8806`, ask "Tell me when BAT-1 is back";
      3. the consent card names `localhost:3100`; Allow;
      4. the chat's Open button opens W3GENT's window, which says "The assistant on 127.0.0.1:8806 asked W3GENT…" and the current value 0;
      5. "Start watch" shows "Watch started";
      6. the caller's chat shows the summary and no feed URL;
      7. in a W3GENT page in the same context, `/app/watches` shows the watch with "Started from 127.0.0.1:8806";
      8. the stub router's log shows no cookie, workspace id or push endpoint sent to the caller's model.
    - `asking twice gives one watch`;
    - `Cancel starts nothing`;
    - `a page that isn't an allowed caller isn't offered start_watch` (the same caller files served from `otherhost` 8804).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd web && npm test`, then the full e2e suite. Expected: all pass.
- [ ] **Step 5: Commit** `feat: other sites' agents start W3GENT watches in W3GENT's own window`.

### Task 5: Started-elsewhere watches in W3GENT's app

**Files:**
- Modify:
  - `web/src/components/app/watch.ts` (`Watch` gains `requestedBy: string | null`; `siteId`/`capabilityId` become `string | null`);
  - `WatchCard.tsx` ("Started from <host>");
  - `WatchEventAct.tsx` and `web/src/app/app/watches/[id]/event/[eid]/page.tsx` (the unlinked copy in Global Constraints; the event is read with Task 1's single-event route);
  - `WatchComposer.tsx` (folded minor: an empty value is refused with "Enter a number." and Preview stays disabled, instead of becoming 0);
  - `web/src/app/app/docs/page.tsx` (a section `#called-by-others`: W3GENT's network URL `https://w3gent.vercel.app/w3gent`, the two shared actions, who may call `start_watch`, and the window);
  - `web/e2e/watches.spec.ts`.

**Interfaces:**
- Consumes: Task 1's `toWatch` fields and single-event route.
- **Produces:** UI only.

- [ ] **Step 1: Write the failing e2e tests** in `watches.spec.ts`:
  - `an unlinked watch's alert points to the provider and to Discover, and offers no W3GENT action`: create it through `POST /api/watches/external`, make an event with the cron, then open the alert;
  - `the alert page reads its event by id`: opening an alert requests `/api/watches/<id>/events/<eid>` (checked with `page.waitForRequest`), and an unknown event id shows "This alert isn't in this workspace.";
  - `an empty condition value is refused, not read as 0`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full e2e suite and `npx eslint src e2e scripts`. Expected: all pass and 0 errors.
- [ ] **Step 5: Commit** `feat(web): watches started from other sites — shown with their caller, alerts that point to the provider, Docs`.

### Task 6: Mendwell calls W3GENT

**Files:**
- Modify:
  - `provider-sites/mendwell/public/repair_service.hocon`:
    - `repair_assistant.tools` adds `https://w3gent.vercel.app/w3gent`;
    - `link_labels` adds `"https://w3gent.vercel.app/w3gent": "W3GENT"`;
    - the instructions replace "Do not offer unimplemented restock alerts or rescheduling." with the text below.
  - `provider-sites/tests/linking-conformance.test.mjs` and `provider-sites/tests/` (whichever test pins Mendwell's network: the partner list and the instruction);
  - `provider-sites/scripts/smoke-live.mjs` (Mendwell's network names W3GENT; W3GENT's bridge manifest names `bridge-actions.js`).
- **The new instruction** (exact): "When a part the visitor needs is out of stock at VoltParts, you may offer: W3GENT can tell you when it's back. Only if they agree, ask w3gent to watch it with the SKU, the field stock, the condition gt 0 and the provider https://voltparts-agentic.vercel.app; W3GENT's own window asks the visitor to confirm. Report only the summary W3GENT returns, never claim a watch started without its id, and never send names, emails or chat text. Do not offer rescheduling."
- `allowed_peers` already has W3GENT, so it doesn't change. VoltParts doesn't change.

- [ ] **Step 1: Write the failing tests:** `Mendwell's front agent can call W3GENT and says when` (the tool and label are present, and the old "unimplemented restock alerts" line is gone); smoke `Mendwell's network names W3GENT`.
- [ ] **Step 2: Run** `cd provider-sites && npm test`. Expected: the new test FAILS.
- [ ] **Step 3: Implement**, then run `node mendwell/build.mjs` (it compiles and `--check`s the network with Cognizant's `build_network.mjs`).
- [ ] **Step 4: Run** `cd provider-sites && npm test`. Expected: all pass, including Cognizant's linking harness L2–L9.
- [ ] **Step 5: Commit** `feat(mendwell): offer a W3GENT watch when a VoltParts part is out of stock`.

### Task 7: Deploy and evidence

**Files:**
- Create: `docs/evidence/plan-07/` (`README.md`, `ledger.md`, `smoke-live.txt`, `smoke-providers.txt`, `check-partner-w3gent-from-mendwell.txt`, `check-partner-mendwell-from-w3gent.txt`, screenshots).
- Modify: `TRACK_H_STATUS.md` (the callable bridge, H-13/HA-13 and H-15/HA-14 partial evidence, FP-08 to FP-10), `docs/superpowers/plans/PRIORITIES.md`.

- [ ] **Step 1:** `cd worker && npx wrangler d1 migrations apply w3gent --remote`, then `npx wrangler deploy`. Expected: `0009_watch_callers.sql` applied, both crons listed.
- [ ] **Step 2:** `cd web && npx vercel deploy --prod`, then `node scripts/smoke-live.mjs`. Expected: all pass. Smoke adds:
  - `/bridge/agent-manifest.json names bridge-actions.js`;
  - `/api/public/watchable?origin=https://voltparts-agentic.vercel.app lists get_part_availability`.
- [ ] **Step 3:** Cognizant's `check_partner.mjs` both ways:
  - `https://w3gent.vercel.app/w3gent --origin https://mendwell-agentic.vercel.app`. Expected: it can be called, and the bridge shares `list_public_watchable` and `start_watch` with that origin.
  - `https://mendwell-agentic.vercel.app/repair_service --origin https://w3gent.vercel.app`. Expected: it can be called.
- [ ] **Step 4:** Mendwell in its documented order:
  1. a preview deploy of the site only;
  2. `node provider-sites/scripts/smoke-live.mjs <preview>`;
  3. promote;
  4. smoke on production.

  No Worker, D1 or record changes.
- [ ] **Step 5: In the built-in browser on production:**
  1. In Mendwell's chat, ask about a VoltParts part that is out of stock, or one whose stock you note.
  2. Its agent offers W3GENT. Agree. The consent card names W3GENT. Allow.
  3. The chat shows the Open button for W3GENT's window (screenshot).
  4. The pane blocks the pop-up that Claude's click opens, so the window is opened by the owner.
  5. Separately, confirm `GET /api/public/watchable` for VoltParts, and that W3GENT's `/app/watches` lists a watch started through `POST /api/watches/external` with `requestedBy` Mendwell (screenshot).
- [ ] **Step 6: The owner-run check** (in the README), in your own Chrome:
  1. on mendwell-agentic.vercel.app, ask Mendwell's agent for a VoltParts part that's out of stock and agree to the W3GENT offer;
  2. Allow → Open → W3GENT's window → "Start watch" (allow notifications);
  3. Mendwell's chat shows the summary;
  4. add stock in VoltParts `/admin`;
  5. within about two minutes, one notification arrives;
  6. the alert → recheck → Open VoltParts.
- [ ] **Step 7:** Write the README and ledger. Tick Plan 7 and the folded minors in `PRIORITIES.md`, update `TRACK_H_STATUS.md`, then commit `chore: deploy being-called and record production evidence`.

## Minors folded in (from PRIORITIES)

| Minor | Task |
|---|---|
| Plan 6: `POST /watches/draft` has no daily limit | 1 |
| Plan 6: watch create uses the allowance before validating; pause/resume/delete don't count; no-op pause/resume record activity | 1 |
| Plan 6: the alert page finds events only among the latest 50 | 1 (route), 5 (page) |
| Plan 6: an empty composer value becomes 0 | 5 (the composer requires a number; test in `watches.spec.ts`) |

The other minors don't touch this plan's code. They stay for the plan that does, or Plan 8. Plan 7b (WebAgentica interop) follows this plan.
