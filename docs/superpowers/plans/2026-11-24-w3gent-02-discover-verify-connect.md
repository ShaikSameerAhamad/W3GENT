# W3GENT Plan 2: Discover, Verify, Connect Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A developer can find an agentic site (by pasted URL, from Cognizant's official directory, or through NANDA Index) and import it after a consent card. W3GENT then:
- validates the site, showing a distinct error for each kind of failure;
- shows a read-only graph of the site's agents, partners and actions;
- runs a live browser test with a step-by-step trace;
- saves connections between sites and exports the settings to paste into the developer's own site.

W3GENT's own agents read all of this, consult VoltParts and Mendwell after the runtime's consent card, and save connections only after the user confirms.

**Architecture:**
- **In the browser:** every contact with another site happens in the visitor's browser, after W3GENT's consent card. A new library, `web/src/lib/agentic/`, fetches and validates manifests and networks with the vendored runtime's own `hocon.js`/`kernel.js`. It runs live tests through a separate, headless runtime `Engine` (`loadTop` → `runtimeAllowedPeers.add(origin)` → `resolveRemote(url).invoke(...)`).
- **On the server:** the Worker stores per-workspace site records, test runs and connections. Its only outbound fetches go to two fixed hosts: the official directory, and NANDA's public API, which sends no CORS header.
- **Agents:** the W3GENT network gains read actions over these records, one draft action and one confirmed write, plus the two provider networks as consented peers.

**Tech Stack:** As Plan 1: Next.js 15 / React 19, Cloudflare Worker + D1, `node:test`, Playwright. No new runtime dependencies. The graph is a small SVG computed by a pure layout function.

**Spec:** `docs/superpowers/specs/2026-11-23-w3gent-design.md`, sections 2.4–2.5, 5, 7.3, 7.4, 7.5 (Discover, Sites), 7.6, 7.9 and 7.10. Plan 1 (`docs/superpowers/plans/2026-11-23-w3gent-01-foundation.md`) and its ledger (`docs/evidence/plan-01/ledger.md`) define everything this plan builds on.

## Global Constraints

- **Plan 1 still holds:** all of its Global Constraints apply unchanged: origin, runtime pin `e34299792cb85f6eb27fed896fdedf65880b458b`, cookie `w3g_ws`, design tokens, no fake states, LF patch anchors, commit attribution, never sitting in `.build/` or `.official/`.
- **Branch:** `feat/w3gent-discover`, cut from `feat/w3gent-foundation` (PR #1, still open). Open its PR against `main` after PR #1 merges, or stack it on `feat/w3gent-foundation` until then.
- **Consent first:** no request to another site's origin before the user approves W3GENT's consent card. The card names the exact origin and the purpose: "read its agent manifest and network", or "run its agents in your browser for a live test". An approval is remembered for that origin only for this browser session (`sessionStorage` key `w3g_consent_v1`). A denial sends nothing.
- **Fetches to other sites:** `credentials: "omit"`, `cache: "no-store"` and `redirect: "follow"`, with a 15 s timeout. HTTPS only, except `http://localhost`, `http://127.0.0.1` and `http://[::1]` (local development and tests).
- **Failure reasons**, the exact strings used everywhere (UI, records, tests): `https_required`, `consent_denied`, `blocked_by_cors`, `manifest_not_found`, `manifest_invalid`, `network_not_found`, `network_invalid`, `timeout`, `policy_refused`, `cycle`, `over_budget`, `model_error`, `unknown`. No near-miss network matching: a requested name must equal a manifest entry's `name` exactly.
- **Status words:** a site is `declared` (imported, never tested), `tested` (its last live test passed) or `failed` (its last live test failed). Nothing shows "connected" or "working" without a passing live test.
- **Server never vouches for a site:** the Worker never fetches agent sites. It stores what the browser observed, labeled as observed by this browser, and caps snapshots at 64 KB.
- **Worker outbound fetches** go only to `https://raw.githubusercontent.com/cognizant-ai-labs/agentic-web/main/docs/agentic_websites.md` and `https://api.nandaindex.org/api/v1/search`. Each has an 8 s timeout and a 1 h cache.
- **Live tests use the free AI quota:** a live test is one probe turn on the visitor's active router (the free W3GENT router unless they set their own key). Probe text: `In one sentence, what can you help with?`. Overall deadline: 60 s.
- **Provider networks:** `https://voltparts-agentic.vercel.app/parts_supply` (label "VoltParts") and `https://mendwell-agentic.vercel.app/repair_service` (label "Mendwell").

## Review Focus

1. **Bare site URLs:** a user pastes a site address with no network name (`https://voltparts-agentic.vercel.app`). They expect W3GENT to read its manifest after consent and offer its networks, not to fail with `network_not_found`. Tested in Task 4.
2. **Redirects to another origin:** a manifest URL that redirects to another origin must fail with `policy_refused` ("redirected to <origin>, which you didn't approve"), not load silently. Tested in Task 4.
3. **The same site twice:** importing a site already in the workspace updates its record (new snapshot, `fetched_at`) and keeps its tests and connections, rather than creating a duplicate. Tested in Task 1.
4. **Removing a site that has connections:** removing a site deletes its connections too, and Overview counts stay right. Tested in Task 1.
5. **A hostile manifest or network** (huge file, deeply nested JSON, `<script>` in names or descriptions): import refuses files over 512 KB with `manifest_invalid` / `network_invalid`, and names render as text, never HTML. Tested in Task 4 (size) and Task 9 (rendering).

---

### Task 1: Worker records for sites, live tests and connections

**Files:**
- Create: `worker/migrations/0002_sites.sql`, `worker/src/sites.js`, `worker/tests/sites.test.mjs`
- Modify: `worker/src/index.js` (routes), `worker/src/index.js` `/workspace/state` (counts)

**Interfaces:**
- Consumes: `resolveWorkspace`, `recordActivity`, `json`, `err` (Plan 1).
- Produces (all under the backend key and `x-workspace-secret`; every query scoped to the resolved workspace):
  - `POST /sites` with body `{networkUrl, source: "url"|"directory"|"nanda", manifestHash, networkHash, snapshot}`:
    - creates or updates the record keyed by `(workspace, networkUrl)` and returns `{ok:true, site}`;
    - `400 invalid_site` if the body is invalid, `413 snapshot_too_large` if over 65536 bytes.
  - `GET /sites` → `{ok:true, sites:[Site]}`, newest `fetched_at` first.
  - `GET /sites/:id` → `{ok:true, site:Site, tests:[TestRun] (latest 10), connections:[Connection]}`, or `404 not_found`.
  - `DELETE /sites/:id` → `{ok:true}`. Also deletes the site's tests and every connection that touches it.
  - `POST /sites/:id/tests` with body `{outcome, reason?, steps:[Step], startedAt, endedAt}`:
    - returns `{ok:true, test:TestRun}` and sets the site `status` to `tested` when `outcome === "passed"`, otherwise `failed`;
    - `steps` holds at most 200 entries and 64 KB.
  - `GET /connections` → `{ok:true, connections:[Connection]}`.
  - `POST /connections` with body `{fromSiteId, toSiteId}` → `{ok:true, connection}`. Both sites must belong to the workspace and differ (`400 invalid_connection`); saving the same pair again returns the existing one.
  - `DELETE /connections/:id` → `{ok:true}`.
  - `/workspace/state` counts gain `sites`, `tests` and `connections`.
- Types:
  - `Site = {id: "site_<12 hex>", networkUrl, origin, networkName, source, status: "declared"|"tested"|"failed", manifestHash, networkHash, snapshot, fetchedAt, lastTestId|null}`
  - `TestRun = {id: "test_<12 hex>", siteId, outcome: "passed"|"failed", reason|null, steps, startedAt, endedAt}`
  - `Connection = {id: "conn_<12 hex>", fromSiteId, toSiteId, createdAt}`
- Activity kinds: `site.added`, `site.updated`, `site.removed`, `site.tested` (detail `{networkName, outcome, reason}`), `connection.saved`, `connection.removed`.
- `sanitizeSteps(steps): Step[]` in `sites.js`:
  - keeps only `kind`, `phase`, `origin`, `peerOrigin`, `network`, `agent`, `tool`, `ms`, `ok`, `error` and `note`;
  - string values are cut at 300 chars;
  - applies Plan 1's `sanitizeDetail` rules for key names.

- [ ] **Step 1: Write the migration**
  - `sites`: id PK, workspace_id, network_url, origin, network_name, source, status, manifest_hash, network_hash, snapshot TEXT, fetched_at, last_test_id, `UNIQUE(workspace_id, network_url)`.
  - `tests`: id PK, workspace_id, site_id, outcome, reason, steps TEXT, started_at, ended_at.
  - `connections`: id PK, workspace_id, from_site_id, to_site_id, created_at, `UNIQUE(workspace_id, from_site_id, to_site_id)`.
  - Indexes on `workspace_id` for each table.
- [ ] **Step 2: Write the failing tests** in `sites.test.mjs` (Plan 1 helpers):
  - `"import creates a declared site record"`: POST with `networkUrl:"https://voltparts-agentic.vercel.app/parts_supply"` → `site.status === "declared"`, `origin === "https://voltparts-agentic.vercel.app"`, `networkName === "parts_supply"`, id matches `/^site_[0-9a-f]{12}$/`.
  - `"importing the same site again updates it and keeps its tests"`: import, add a test, import again with a new `networkHash` → one row, new hash, test still listed (Review Focus 3).
  - `"invalid bodies are refused"`: `networkUrl:"ftp://x/y"`, a missing snapshot, `source:"other"` → 400 `invalid_site`.
  - `"snapshots over 64 KB are refused"` → 413 `snapshot_too_large`.
  - `"a passing test marks the site tested, a failing one failed"`.
  - `"steps are sanitized"`: a step `{kind:"remote_call", requestPayload:{secret:1}, error:"x".repeat(400), apiKey:"k"}` → stored keys ⊆ the allowed list, error 300 chars.
  - `"connections need two different sites of this workspace"`: same id twice → 400; a site from another workspace → 400; a valid pair saved twice → one connection.
  - `"removing a site removes its tests and connections"` (Review Focus 4): counts on `/workspace/state` go back to 0.
  - `"records are isolated per workspace"`: `S2` cannot GET or DELETE `S1`'s site (404) or connection (404).
- [ ] **Step 3: Run to verify they fail**

Run: `npm --prefix worker test`
Expected: FAIL (routes missing)

- [ ] **Step 4: Implement `worker/src/sites.js`** (route handlers taking `(db, ws, request, now)`) and wire them into `index.js`. URL validation: `https:` or loopback `http:`, at least one path segment; `networkName` = last segment, `origin` = URL origin.
- [ ] **Step 5: Run to verify they pass**

Run: `npm --prefix worker test`
Expected: PASS (Plan 1's 29 plus the new ones)

- [ ] **Step 6: Commit**

```bash
git add worker
git commit -m "feat(worker): per-workspace sites, live tests and connections"
```

---

### Task 2: Worker discovery sources: official directory and NANDA Index

**Files:**
- Create: `worker/src/discovery.js`, `worker/tests/discovery.test.mjs`, `worker/tests/fixtures/agentic_websites.md` (a copy of the current file)
- Modify: `worker/src/index.js`

**Interfaces:**
- Produces:
  - `GET /directory` (backend key only; no workspace needed) → `{ok:true, fetchedAt, entries:[{name, url, description, team, agentUrl}]}`, or `503 {ok:false, reason:"directory_unavailable"}`.
  - `GET /nanda/search?q=` (backend key only; `q` 2–80 chars, else `400 invalid_query`) → `{ok:true, results:[{orgId, name, domain, identifier, domainVerified}]}` (at most 20), or `503 {ok:false, reason:"nanda_unavailable"}`.
  - `parseDirectory(markdown: string): Entry[]`. Reads the table whose header row starts with `| URL | Name |`. `agentUrl` is the href of the `[Link](...)` in the last column; rows without an `https://` URL are dropped.
  - `domainFromIdentifier(urn: string): string|null`: `urn:air:<domain>:...` → `<domain>` when it looks like a hostname, else null.
  - Caching: the Workers Cache API (`caches.default`), keyed by the upstream URL, `max-age=3600`. In tests the cache is absent, so the code falls back to no caching.

- [ ] **Step 1: Write the failing tests**
  - `"parses the official directory table"`: the fixture yields ≥ 17 entries; the entry named `Deadline Desk` has `url` `https://deadline-desk-agent.vercel.app/` and `agentUrl` `https://deadline-desk-agent.vercel.app/deadline_desk.network.json`.
  - `"directory upstream failure is directory_unavailable"`: stub fetch rejects → 503.
  - `"nanda search maps results and caps them"`: stub returns 30 results `{org_id, display_name, identifier:"urn:air:triplab.ai:catalog:root", domain_verified:true}` → 20 results, `domain === "triplab.ai"`.
  - `"nanda query length is checked"`: `q=a` → 400 `invalid_query`.
  - `"nanda upstream failure is nanda_unavailable"`.
  - `"only the two fixed hosts are fetched"`: record the URLs fetched across the routes → every one starts with one of the two constants.
- [ ] **Step 2: Run to verify they fail**

Run: `npm --prefix worker test`
Expected: FAIL

- [ ] **Step 3: Implement `discovery.js`** and its routes, with an 8 s `AbortSignal.timeout` on every fetch.
- [ ] **Step 4: Run to verify they pass**

Run: `npm --prefix worker test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add worker
git commit -m "feat(worker): official directory and NANDA Index search"
```

---

### Task 3: Proxy routes with path parameters

**Files:**
- Modify: `web/src/server/backend.js`, `web/tests/backend.test.mjs`

**Interfaces:**
- Produces: `ALLOWED_ROUTES` entries become `{method, path}` (exact) or `{method, pattern: RegExp}`.
  - Added exact: `GET sites`, `POST sites`, `GET connections`, `POST connections`, `GET directory`, `GET nanda/search`.
  - Added patterns: `GET|DELETE /^sites\/site_[0-9a-f]{12}$/`, `POST /^sites\/site_[0-9a-f]{12}\/tests$/`, `DELETE /^connections\/conn_[0-9a-f]{12}$/`.
  - `directory` and `nanda/search` are forwarded with no workspace secret and need no cookie.
- [ ] **Step 1: Write the failing tests**
  - `"site ids must match the pattern"`: `GET sites/site_0123456789ab` is forwarded; `GET sites/../workspace/state`, `GET sites/site_XYZ` and `DELETE sites` → 404, 0 calls.
  - `"directory needs no cookie and sends no workspace secret"`: forwarded headers have no `x-workspace-secret`.
  - `"query strings pass through"`: `GET nanda/search?q=travel` → upstream URL ends `/nanda/search?q=travel`.
- [ ] **Step 2: Run to verify they fail**

Run: `npm --prefix web test`
Expected: FAIL

- [ ] **Step 3: Implement** the matcher (exact path or `pattern.test(routePath)`) and the `public` flag for the two discovery routes.
- [ ] **Step 4: Run to verify they pass**

Run: `npm --prefix web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/server/backend.js web/tests/backend.test.mjs
git commit -m "feat(web): proxy routes for sites, connections and discovery"
```

---

### Task 4: Browser inspection library

**Files:**
- Create: `web/src/lib/agentic/url.js`, `web/src/lib/agentic/inspect.js`, `web/src/lib/agentic/snapshot.js`, `web/tests/inspect.test.mjs`

**Interfaces:**
- Produces (`url.js`):
  - `parseSiteInput(input: string): {ok:true, origin, base, networkName: string|null, networkUrl: string|null} | {ok:false, reason:"https_required"|"invalid_url"}`. `networkName` is null when the path is empty or `/`. Trailing `.network.json`/`.hocon` paths are rejected as `invalid_url`, with detail "paste the site address or its network URL".
- Produces (`inspect.js`):
  - `inspectSite(input: {base, networkName|null}, deps: {fetchImpl?, runtime: {parseHocon, AgentNetwork, validateNetwork}, timeoutMs = 15000, maxBytes = 524288}): Promise<InspectResult>`.
  - `InspectResult = {ok:true, base, networkName, networkUrl, networks: string[], manifestHash, networkHash, snapshot} | {ok:false, reason, detail, networks?: string[]}`.
  - Behavior:
    - fetches `<base>/agent-manifest.json`. A `TypeError` maps to `blocked_by_cors`; 404 to `manifest_not_found`; a non-JSON or invalid shape (no `networks` array) to `manifest_invalid`.
    - when `networkName` is null: one network is auto-selected; several give `{ok:false, reason:"network_choice", networks}`.
    - otherwise it needs an exact `name` match, else `network_not_found` with `networks`;
    - resolves `hocon` against `base` and fetches it. `.json` is parsed with `JSON.parse`, anything else with `parseHocon`;
    - builds `new AgentNetwork(config, name)` and runs `validateNetwork`. Errors map to `network_invalid` with the first error as detail;
    - a response whose `url` origin differs from the requested origin maps to `policy_refused`, with detail "redirected to <origin>, which you didn't approve";
    - a body over `maxBytes` maps to `manifest_invalid` / `network_invalid`;
    - an abort maps to `timeout`.
  - `sha256Hex(text): Promise<string>`.
  - `loadRuntimeModules(): Promise<{parseHocon, AgentNetwork, validateNetwork}>`, a browser-only dynamic import of `/runtime/hocon.js` and `/runtime/kernel.js` with `webpackIgnore`.
- Produces (`snapshot.js`):
  - `buildSnapshot(manifest, network): Snapshot`, where `Snapshot = {name, frontMan, description, peerPolicy, allowedPeers: string[], bridge: boolean, actions: string[], agents:[{name, description, tools: string[]}], edges:[{from, to, kind: "agent"|"peer"|"mcp"|"action"}], peers: string[], mcps: string[]}`.
  - Agent-to-agent edges come from `tools`. Peer edges come from external refs, MCP edges from MCP refs, and action edges link the front agent to each `actions.agentTools` name as `website_<name>`. Every element is declared data from the files, never inferred.

- [ ] **Step 1: Write the failing tests** with a fake `fetchImpl` that serves URL → response, and runtime modules imported from a temp agent build via `buildTemp()` (Plan 1 helper) at `<dir>/public/runtime/{hocon,kernel}.js`:
  - `"bare site URL offers its networks"` (Review Focus 1): `parseSiteInput("https://voltparts-agentic.vercel.app")` → `networkName:null`. `inspectSite` with a one-network manifest → `ok`, `networkName:"parts_supply"`. With two networks → `reason:"network_choice"` and both names.
  - `"http is refused except loopback"`: `http://example.com/x` → `https_required`; `http://127.0.0.1:8790/fixture` → ok.
  - `"each failure has its own reason"`: fetch throws `TypeError` → `blocked_by_cors`; manifest 404 → `manifest_not_found`; manifest `{}` → `manifest_invalid`; name `parts_suply` → `network_not_found` with `networks:["parts_supply"]`; network referencing a missing agent → `network_invalid`; fetch never resolves with `timeoutMs:50` → `timeout`.
  - `"redirect to another origin is refused"` (Review Focus 2): response `url` on another origin → `policy_refused`.
  - `"oversized files are refused"` (Review Focus 5): a 600 KB manifest → `manifest_invalid`.
  - `"fetches omit credentials"`: every recorded init has `credentials:"omit"` and `cache:"no-store"`.
  - `"snapshot is built from declared data only"`: the VoltParts manifest and network (copied to `web/tests/fixtures/voltparts/` from `provider-sites/voltparts/public/`, the network compiled by the temp build) → agents `parts_assistant` and `compatibility_analyst`; an edge `parts_assistant → compatibility_analyst` (`agent`); a peer edge to `https://mendwell-agentic.vercel.app/repair_service`; action edges for the five `agentTools`; `bridge:true`.
- [ ] **Step 2: Run to verify they fail**

Run: `npm --prefix web test`
Expected: FAIL

- [ ] **Step 3: Implement** the three modules as plain browser ES modules with no imports from React. They take every dependency as a parameter, so they run unchanged in tests.
- [ ] **Step 4: Run to verify they pass**

Run: `npm --prefix web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/agentic web/tests/inspect.test.mjs web/tests/fixtures
git commit -m "feat(web): browser inspection of agentic sites with distinct failures"
```

---

### Task 5: Live test runner

**Files:**
- Create: `web/src/lib/agentic/live-test.js`, `web/tests/live-test.test.mjs`

**Interfaces:**
- Consumes: `sanitizeSteps` semantics from Task 1. The step shape is kept client-side too, so the UI shows exactly what is stored.
- Produces:
  - `PROBE = "In one sentence, what can you help with?"`
  - `runLiveTest(networkUrl: string, deps: {createEngine: () => Engine, deadlineMs = 60000, onStep?: (Step) => void}): Promise<{outcome:"passed"|"failed", reason: string|null, reply: string|null, steps: Step[], startedAt, endedAt}>`.
  - It runs on a fresh engine from `createEngine()`:
    - `await engine.loadTop()`;
    - `engine.runtimeAllowedPeers.add(new URL(networkUrl).origin)`;
    - `const session = await engine.resolveRemote(networkUrl, [], null)`;
    - `await session.invoke({ request: PROBE })`. The first string parameter of the front agent's schema is used when it isn't named `request`.
  - `Step`s come from the engine's `trace` `event`s (`detail.kind`, `detail.phase`, origins, network, agent/tool names, durations, error message). Payload fields are never copied.
  - `classifyError(err: Error): reason`, by message:
    - `/allowed_peers|Policy:/` → `policy_refused`;
    - `/cycle/i` → `cycle`;
    - `/max(imum)? steps|step limit|budget/i` → `over_budget`;
    - `/No published network named/` → `network_not_found`;
    - `/manifest fetch 404/` → `manifest_not_found`;
    - `TypeError` / `/Failed to fetch|NetworkError/` → `blocked_by_cors`;
    - `/LLM HTTP|model/i` → `model_error`;
    - the deadline → `timeout`;
    - anything else → `unknown`.
  - `passed` requires a non-empty reply string. An empty reply is `failed` with `model_error`.
  - Deferred to Plan 3: the design's optional bridge-read step of the live test (calling one shared read through the site's bridge) lands with capabilities, which need the same bridge code.
  - `createBrowserEngine(): Promise<Engine>` (browser only): dynamic-imports `/runtime/engine.js`, `/runtime/trace.js` and `/runtime/byok.js`. It builds `new Engine({originUrl: location.origin, trace: new TraceBus(), sandboxWorkerUrl: location.origin + "/runtime/sandbox-worker.js", byokKey, routerOverride, modelOverride})` from the selected BYOK profile, the same way the runtime's `boot()` does.

- [ ] **Step 1: Write the failing tests** with a fake engine (an object with `trace` as an `EventTarget`, plus `loadTop`, `runtimeAllowedPeers: new Set()` and `resolveRemote` returning `{invoke, func}`):
  - `"a non-empty reply passes and allows only the tested origin"`: `runtimeAllowedPeers` gets exactly the target origin; outcome `passed`; reply recorded.
  - `"errors are classified"`: `resolveRemote` rejects with each message above → the matching reason.
  - `"the deadline fails as timeout"`: `invoke` never resolves, `deadlineMs:50` → `timeout`.
  - `"steps never carry payloads"`: an emitted event with `requestPayload`, `prompt` and `messages` → none of these keys in `steps`.
  - `"each run uses a fresh engine"`: two runs → `createEngine` called twice.
- [ ] **Step 2: Run to verify they fail**

Run: `npm --prefix web test`
Expected: FAIL

- [ ] **Step 3: Implement `live-test.js`.**
- [ ] **Step 4: Run to verify they pass**

Run: `npm --prefix web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/agentic/live-test.js web/tests/live-test.test.mjs
git commit -m "feat(web): live browser test of a site's agents with a step trace"
```

---

### Task 6: Graph layout and connection export

**Files:**
- Create: `web/src/lib/agentic/graph.js`, `web/src/lib/agentic/export.js`, `web/tests/graph-export.test.mjs`

**Interfaces:**
- Produces (`graph.js`):
  - `layoutGraph(snapshot: Snapshot): {width, height, nodes:[{id, label, kind:"front"|"agent"|"peer"|"mcp"|"action", x, y}], edges:[{from, to, kind}]}`.
  - Layout: deterministic layers. The front agent is in row 0, agents reachable from it are in row 1, deeper agents in row 2, and peers/MCP/actions in a final row. Nodes are 160 px wide with 40 px gaps, rows 110 px apart.
- Produces (`export.js`):
  - `buildConnectionExport(from: {networkName, origin}, to: {networkUrl, origin, networkName, label}): {linksJson: object, allowedPeers: string[], toolRef: string, linkLabel: object, writesNote: string}`.
  - `linksJson` = `{version:1, networks:{[from.networkName]:{[to.networkName]: to.networkUrl}}}`; `allowedPeers` = `[to.origin]`; `toolRef` = `to.networkUrl`; `linkLabel` = `{[to.networkUrl]: to.label}`.
  - `writesNote` = `"If your site needs to start bookings or other writes on <to.origin>, ask its owner to add <from.origin> to the allowed callers in its bridge (bridge/callers.js on sites built with Cognizant's agentify skill)."`.
- [ ] **Step 1: Write the failing tests**
  - `"layout is deterministic and layered"`: the VoltParts snapshot → `parts_assistant` at row 0 (y = 0), `compatibility_analyst` at row 1, the Mendwell peer and the five actions in the last row; the same input gives the same output.
  - `"no node or edge is invented"`: node ids ⊆ snapshot agents ∪ peers ∪ mcps ∪ actions; edges equal the snapshot edges.
  - `"export matches Cognizant's check_partner suggestion"`: from W3GENT (`w3gent`, `https://w3gent.vercel.app`) to VoltParts → `allowedPeers` `["https://voltparts-agentic.vercel.app"]`, `toolRef` `"https://voltparts-agentic.vercel.app/parts_supply"`, `linksJson.networks.w3gent.parts_supply` equals that URL.
- [ ] **Step 2: Run to verify they fail**

Run: `npm --prefix web test`
Expected: FAIL

- [ ] **Step 3: Implement** both modules.
- [ ] **Step 4: Run to verify they pass**

Run: `npm --prefix web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/agentic/graph.js web/src/lib/agentic/export.js web/tests/graph-export.test.mjs
git commit -m "feat(web): declared-only graph layout and connection export"
```

---

### Task 7: W3GENT agents gain site actions and the provider peers

**Files:**
- Modify: `web/public/site-actions.js`, `web/public/w3gent.hocon`, `web/agent/agent-manifest.template.json`, `web/tests/site-actions.test.mjs`, `web/tests/conformance.test.mjs`

**Interfaces:**
- Consumes: the Task 1 routes through `/api`.
- Produces the actions:
  - **Reads:** `list_sites`, `inspect_site({siteId})` (returns the stored site with its snapshot, latest tests and connections), `list_connections`.
  - **Draft:** `prepare_connection({fromSiteId, toSiteId})`. Effect `read`; it changes nothing and returns `{ok:true, draft:{from, to, export}}` using `buildConnectionExport`, after checking that both sites exist.
  - **Write:** `save_connection({fromSiteId, toSiteId})`. Effect `irreversible`, so the runtime asks the user first; it calls `POST /api/connections` and returns the saved connection, or `{ok:false, reason}`.
- `agentTools` becomes: `get_workspace_state`, `list_activity`, `list_sites`, `inspect_site`, `list_connections`, `prepare_connection`, `save_connection`.
- Manifest `allowed_peers` = both provider origins (Plan 1 Task 5 ruling, resolved here).
- `network_specialist.tools` = the two provider network URLs; `link_labels` maps them to "VoltParts" and "Mendwell".
- `network_specialist` instructions add:
  - use `list_sites`/`inspect_site` for imported sites and report each one's status word exactly;
  - consult VoltParts or Mendwell only when the user asks about them, and send no private details;
  - prepare a connection first, and save it only when the user asks to save it;
  - importing and live-testing a new site happen in Discover and Sites, so point the user there.
- `site-actions.js` imports `buildConnectionExport` from `/w3gent/export.js`. The build copies `web/src/lib/agentic/export.js` to `web/public/w3gent/export.js`: add that copy step to `buildAgent`, and add the path to `.gitignore`.

- [ ] **Step 1: Write the failing tests**
  - `site-actions.test.mjs`:
    - `"registers the site and connection actions with the right effects"`: `save_connection` is `irreversible`; every other action is `read`.
    - `"prepare_connection writes nothing"`: only GET requests are made.
    - `"save_connection posts the pair"`.
    - `"every agentTools action is registered"` (still green).
  - `conformance.test.mjs`:
    - `"provider peers are allowed and referenced"`: `allowed_peers` equals both origins, and `network_specialist.tools` includes both network URLs.
    - `"the build has no warnings"`: `buildAgent` output contains no `WARNING:` lines.
    - `"no agent passes private context downstream"`: for every agent, `allowedDownstreamSly(spec)` from the built `kernel.js` is empty (MVP §6 private-context check).
- [ ] **Step 2: Run to verify they fail**

Run: `npm --prefix web test`
Expected: FAIL

- [ ] **Step 3: Implement** the actions, the hocon and manifest changes, and the build copy step.
- [ ] **Step 4: Run to verify they pass**

Run: `npm --prefix web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web .gitignore
git commit -m "feat(web): W3GENT agents read sites, prepare and confirm connections, consult providers"
```

---

### Task 8: Browser tests with fixture partner sites (written before the pages)

**Files:**
- Create: `web/e2e/fixture-sites.mjs`, `web/e2e/fixtures/sites/{good,nocors,malformed,cycle_a,cycle_b,loop,outbound}/`, `web/e2e/discover.spec.ts`
- Modify: `web/e2e/playwright.config.ts` (start the fixture server), `web/e2e/stub-router.mjs` (fixture behaviors), `web/e2e/start-web.mjs` (none expected)

**Interfaces:**
- **Fixture server:** `fixture-sites.mjs` serves each fixture folder on its own loopback port, one origin per site:

  | Fixture | Port | Contents |
  |---|---|---|
  | `good` | 8790 | Network `fixture_good`: front `fixture_front` → `fixture_helper` |
  | `nocors` | 8791 | Same as `good`, served without `Access-Control-Allow-Origin` |
  | `malformed` | 8792 | Network references a missing agent |
  | `cycle_a` | 8793 | Calls `cycle_b` |
  | `cycle_b` | 8794 | Calls `cycle_a` |
  | `loop` | 8795 | Front agent with a tool `loop_forever` |
  | `outbound` | 8796 | Calls `http://127.0.0.1:8797/never` but doesn't list it in `allowed_peers` |

  - Every site except `nocors` sends `Access-Control-Allow-Origin: *`.
  - `GET /__log` on each port returns the requests that site received (path, headers).
- **Stub router additions:**
  - an offered tool `loop_forever` is always called (reaching over-budget);
  - an offered `fixture_helper` is called once, then the reply is `"Fixture site reply."`.

- [ ] **Step 1: Write the browser tests** in `discover.spec.ts`, against the pages Tasks 9–10 build (their selectors are the visible texts named there):
  - `"import a site by address after consent"`: Discover → `http://127.0.0.1:8790/fixture_good` → Import → dialog shows `http://127.0.0.1:8790` → Allow → link to the new site; Sites shows it as `declared`.
  - `"denied consent sends nothing"`: Import `http://127.0.0.1:8795/fixture_loop` → Don't allow → "Nothing was sent", and port 8795's `/__log` is empty.
  - `"each import failure is distinct"`: `nocors` → the CORS sentence; `malformed` → "network_invalid" text; `http://127.0.0.1:8790/fixture_goood` → "has no network named fixture_goood" listing `fixture_good`; `http://example.com/x` → the HTTPS sentence.
  - `"live test passes with a step trace"`: on the `good` site → Run live test → Allow → outcome passed with "Fixture site reply."; status `tested`; the trace lists `fixture_front`.
  - `"partners never receive the cookie or a key"`:
    - set a BYOK profile (`localStorage["nsweb-byok-profiles-v1"]`) whose router is `http://localhost:3100/api/llm/v1` and key `sk-e2e-isolation-key-0001`;
    - run the `good` live test;
    - port 8790's `/__log` has no `cookie` header, no `authorization` header and no `sk-e2e-isolation-key-0001`.
  - `"a composition cycle fails visibly"`: live test on `cycle_a` (consent to both, when asked) → reason `cycle`, status `failed`.
  - `"an over-budget run fails visibly"`: live test on `loop` → reason `over_budget`.
  - `"a denied origin fails visibly"`: live test on `outbound` → reason `policy_refused`, and port 8797 receives nothing.
  - `"connections export the partner settings"`: import `good` and `cycle_b`, prepare a connection from `good` to `cycle_b`, save it (confirm) → the export shows `"allowed_peers"` with `http://127.0.0.1:8794`; Overview counts show 1 connection.
  - `"names render as text"` (Review Focus 5): the `good` fixture's front agent description contains `<img src=x onerror=alert(1)>` → visible as literal text; no `img[src="x"]` element exists.
  - `"directory and NANDA failures are honest"`: route `**/api/directory` → 503 → "couldn't be loaded"; route `**/api/nanda/search**` → 503 → "unavailable right now".
- [ ] **Step 2: Run to verify they fail**

Run: `npm --prefix web run e2e`
Expected: the new tests FAIL (pages missing); Plan 1's 10 pass

- [ ] **Step 3: Commit the fixtures and failing tests** (they turn green in Tasks 9–10)

```bash
git add web/e2e
git commit -m "test(web): browser tests for discovery, live tests and MVP peer checks"
```

---

### Task 9: Discover page

**Files:**
- Create: `web/src/app/app/discover/page.tsx`, `web/src/components/app/ConsentDialog.tsx`, `web/src/components/app/useConsent.ts`, `web/src/components/app/importSite.ts`
- Modify: `web/src/components/app/AppNav.tsx` (add Discover and Sites after Overview)

**Interfaces:**
- Consumes: Tasks 1, 3 and 4.
- Produces:
  - `useConsent(): {ask(origin: string, purpose: string): Promise<boolean>, dialog: ReactNode}`. It remembers approvals per origin in `sessionStorage["w3g_consent_v1"]` for the session. The dialog shows the origin in monospace, the purpose, and "Allow" / "Don't allow", with focus starting on "Don't allow". Escape means deny.
  - `importSite(input, {ask, source}): Promise<{ok:true, site} | {ok:false, reason, detail?, networks?}>`. Steps:
    1. `parseSiteInput`;
    2. `ask(origin, "read its agent manifest and network")`; a denial returns `consent_denied` without fetching;
    3. `inspectSite`;
    4. `POST /api/sites`.
- **Discover page sections:**
  1. **"Add by address":** an input and an Import button. The result shows success with a link to the site, a network chooser, or the reason as a human sentence:
     - `blocked_by_cors`: "The browser couldn't read this site's files. Most often the site doesn't allow other sites to read them (no CORS header)."
     - `manifest_not_found`: "No agent-manifest.json at this address."
     - `network_not_found`: "This site has no network named X. It publishes: …"
     - `consent_denied`: "Nothing was sent."
     - and so on for every reason.
  2. **"From the official directory":** entries from `GET /api/directory`, each with Import (source `directory`; the import uses the entry's `url` as a bare site URL). Unavailable shows "The official directory couldn't be loaded right now."
  3. **"Search NANDA Index":** a query box → results with org name, domain and a "verified domain" badge. "Check for an agentic site" runs `importSite("https://<domain>", {source:"nanda"})`. A note under the box says "NANDA lists organisations and agents of many kinds; W3GENT can import only those that publish an Open Agentic Web agent-manifest.json." Unavailable shows "NANDA Index search is unavailable right now."
- Every name and description is rendered as text (React escaping); no `dangerouslySetInnerHTML` anywhere in `web/src/app/app/**`.

- [ ] **Step 1: The Discover cases in Task 8's `discover.spec.ts` are this task's failing tests.**
- [ ] **Step 2: Implement** the page, dialog, hook and import helper.
- [ ] **Step 3: Build, then run the Discover cases**

Run: `npm --prefix web run build && npm --prefix web run e2e -- -g "import|consent|failure is distinct|directory and NANDA"`
Expected: build passes; these cases PASS

- [ ] **Step 4: Commit**

```bash
git add web/src
git commit -m "feat(web): Discover agentic sites by address, official directory and NANDA Index"
```

---

### Task 10: Sites list and site detail (graph, live test, connections, export)

**Files:**
- Create: `web/src/app/app/sites/page.tsx`, `web/src/app/app/sites/[id]/page.tsx`, `web/src/components/app/SiteGraph.tsx`, `web/src/components/app/TestTrace.tsx`, `web/src/components/app/ConnectionPanel.tsx`
- Modify: `web/src/app/app/page.tsx` (Overview counts for sites, tests and connections)

**Interfaces:**
- Consumes: Tasks 1, 4, 5 and 6, and `useConsent` from Task 9.
- Produces:
  - **Sites list:** name, origin, status word, source, fetched time.
  - **Site detail:**
    - **Provenance:** network URL, `fetchedAt`, manifest/network hashes (first 12 chars), "observed by this browser".
    - **Graph:** `SiteGraph` renders `layoutGraph` as SVG `<text>` nodes, with a caption "Every agent and link here is declared in the site's own files". Below it sits an accessible table of the same edges (from, to, kind).
    - **"Run live test":**
      1. `ask(origin, "run its agents in your browser for a live test")`; a denial records nothing and shows "Nothing was sent";
      2. `runLiveTest(networkUrl, {createEngine: createBrowserEngine})`;
      3. `POST /api/sites/:id/tests`.
      - `TestTrace` lists the steps live as they arrive, then the outcome and the reason sentence.
    - **Connections:** choose another imported site → "Prepare" shows the export (`buildConnectionExport`) → "Save connection" opens a confirm dialog → `POST /api/connections`. Each saved connection shows its export (with copy buttons) and a Remove action.
    - **Remove site:** a confirm dialog, then `DELETE /api/sites/:id`, then back to the list.
  - **Overview:** shows counts for sites, tests and connections.

- [ ] **Step 1: The remaining cases in Task 8's `discover.spec.ts` are this task's failing tests.**
- [ ] **Step 2: Implement** the pages and components.
- [ ] **Step 3: Build and run the whole browser suite**

Run: `npm --prefix web run build && npm --prefix web run e2e`
Expected: build passes; all tests PASS (Plan 1's 10 plus Task 8's)

- [ ] **Step 4: Commit**

```bash
git add web/src
git commit -m "feat(web): site detail with declared graph, live test trace and connection export"
```

---

### Task 11: Deploy and verify on production

**Files:**
- Create: `docs/evidence/plan-02/README.md` (plus screenshots and outputs)
- Modify: `web/scripts/smoke-live.mjs` (new checks), `TRACK_H_STATUS.md`

**Interfaces:**
- New smoke checks:
  - `GET /api/directory` → `ok` with ≥ 10 entries;
  - `GET /api/nanda/search?q=agent` → `ok`, or `nanda_unavailable` (reported as WARN, not a failure, since a third party runs it);
  - the manifest's `allowed_peers` includes both providers.

- [ ] **Step 1: Apply the D1 migration and deploy the Worker**

Run: `cd worker && npx wrangler d1 migrations apply DB --remote && npx wrangler deploy`
Expected: `0002_sites.sql` applied; deployed

- [ ] **Step 2: Deploy the site and smoke-test it**

Run: `cd web && npx vercel deploy --prod --yes && node scripts/smoke-live.mjs`
Expected: all checks PASS (NANDA may WARN)

- [ ] **Step 3: Production browser checks, saved as evidence.** In a fresh browser on `https://w3gent.vercel.app`:
  1. import VoltParts by bare address, Mendwell from the directory, and one third-party directory site (Deadline Desk);
  2. live-test each, recording outcomes honestly;
  3. look at VoltParts' graph;
  4. prepare and save the connection VoltParts → Mendwell, then copy the export;
  5. in the W3GENT chat, ask "Ask VoltParts which Pixel 7a battery fits" → the runtime's consent card names `voltparts-agentic.vercel.app` → Allow → an answer from the VoltParts network run in this browser;
  6. ask "List my sites and their status" → it matches the Sites page.
- [ ] **Step 4: Partner check both ways**

Run: `node web/.official/skills/agentify-website/scripts/check_partner.mjs https://w3gent.vercel.app/w3gent` and the same for `https://voltparts-agentic.vercel.app/parts_supply`
Expected: OK, both

- [ ] **Step 5: Record**
  - Save the evidence in `docs/evidence/plan-02/`.
  - Update `TRACK_H_STATUS.md`:
    - H-07, H-08, H-09, HA-04, HA-05, HA-06, HA-07;
    - FP-05 and FP-07 (with the e2e test names), FP-06 (cookie and key isolation, private context);
    - G1 and G2.
- [ ] **Step 6: Commit**

```bash
git add docs/evidence/plan-02 web/scripts/smoke-live.mjs TRACK_H_STATUS.md
git commit -m "chore: deploy discover/verify/connect and record evidence"
```
