# W3GENT Plan 1: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put `https://w3gent.vercel.app` live as a conforming agentic website. It publishes a manifest, network and links, and runs the pinned browser runtime with four W3GENT agents that read real W3GENT records through registered site actions. It also has free AI without a key, per-browser workspaces, an activity log and the `/app` shell, all proven by deterministic browser tests.

**Architecture:**
- The Next.js 15 app in `web/` serves the landing page at `/`, the app at `/app`, and the public agent files and vendored runtime from `web/public/`.
- Same-origin route handlers under `/api` forward to a new Cloudflare Worker `w3gent-api` with a D1 database `w3gent`. They use a server-side `BACKEND_AUTH` secret and the browser's workspace cookie.
- The runtime is Cognizant's agentify-website runtime at the pinned commit, copied and patched at build time, exactly as the provider sites do it.

**Tech Stack:** Node ≥22 (CI and tests on Node 24), Next.js 15.5 / React 19, Tailwind 4, Cloudflare Workers + D1 (wrangler), `node:test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-23-w3gent-design.md` (roadmap: `docs/superpowers/plans/2026-11-23-w3gent-roadmap.md`).

## Global Constraints

- Production origin: `https://w3gent.vercel.app`. Every absolute W3GENT URL in generated files comes from the `W3GENT_ORIGIN` build variable, default `https://w3gent.vercel.app`.
- Runtime pin: agentic-web commit `e34299792cb85f6eb27fed896fdedf65880b458b`. Its `skills/agentify-website/runtime/` is copied unmodified except through build-time patch scripts, and each patch throws if its anchor text is missing.
- Network name `w3gent`, front agent `front_coordinator`, specialists `network_specialist`, `capability_specialist`, `watch_specialist`.
- Free AI model: `nvidia/nemotron-3.5-super-vl-120b-a12b`. Limits: 40 calls / 10 min and 300 / day per IP, 3000 / day site-wide, `max_tokens` ≤ 1024. The NVIDIA key exists only as a Worker secret.
- Provider origins: `https://voltparts-agentic.vercel.app`, `https://mendwell-agentic.vercel.app`.
- Workspace cookie: `w3g_ws`, a 32-byte random value, base64url (43 chars), `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=34560000`. The Worker stores only its SHA-256 hex.
- License: Apache-2.0 for the whole repo. The vendored runtime keeps its own `LICENSE.txt`.
- Design tokens: `#0A0D11` (ink), `#FFF5E4` (paper), `#E94A23` (accent); fonts Geist and IBM Plex Mono; CTA label is always "Launch Studio". Target WCAG 2.2 AA at 375 px and up.
- **No fake states:** no control appears in the app unless it works. Unbuilt sections (Discover, Sites, Capabilities, Watches) are absent from navigation in this plan.
- **Line endings:** builds run with `core.autocrlf=false` and normalize CRLF→LF before matching patch anchors.
- **Commits:** work on branch `feat/w3gent-foundation`, cut from the current `feat/provider-foundation`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Never** leave a shell's working directory inside any `.build/` or `.official/` folder (EPERM on rebuilds).

## Review Focus

1. **Workspace cookie blocked or missing** (privacy mode, cookies off): `/api/workspace/*` answers `401 {ok:false, reason:"workspace_cookie_missing"}` and the app shows "W3GENT needs a first-party cookie to keep your workspace", never a 500 or a blank app. Test in Task 4.
2. **Spoofed backend headers from the browser:** a request to `/api/...` that carries its own `x-demo-auth` or `x-workspace-secret` must have them stripped. Only the cookie selects the workspace. Test in Task 4.
3. **Concurrent first visits:** two `POST /workspace/ensure` calls with the same secret create exactly one workspace row. Test in Task 2.
4. **Worker down:** `/agent-manifest.json`, `/w3gent.network.json`, `/links.json` and `/runtime/index.js` still return 200, and the app shows "Backend unavailable" instead of crashing. Test in Task 8.
5. **Free AI exhausted or upstream failing:** the chat shows the Worker's readable reason (quota, upstream error, timeout) and the agent panel stays usable for BYOK. Test in Task 3 (Worker reason text) and Task 8 (panel shows it).

---

### Task 1: Repository baseline

**Files:**
- Create: `LICENSE` (Apache-2.0 full text), `NOTICE`, `SECURITY.md`, `CONTRIBUTING.md`, `TRACK_H_STATUS.md`, `.github/workflows/ci.yml`, `package.json` (root), `tests/repo.test.mjs`
- Modify: `.gitignore`, `README.md` (currently untracked; replace with W3GENT overview)

**Interfaces:**
- Produces: root `npm test`, which runs `node --test tests/*.test.mjs` then `npm --prefix worker test` and `npm --prefix web test`. Later tasks add those workspaces' own `test` scripts.

- [ ] **Step 1: Create the branch**

Run: `git switch -c feat/w3gent-foundation`
Expected: `Switched to a new branch 'feat/w3gent-foundation'`

- [ ] **Step 2: Write the failing test** `tests/repo.test.mjs`
  - `test("license is Apache-2.0")`: `LICENSE` includes `"Apache License"` and `"Version 2.0, January 2004"`.
  - `test("NOTICE credits the vendored runtime")`: `NOTICE` includes `"cognizant-ai-labs/agentic-web"`, `"e34299792cb85f6eb27fed896fdedf65880b458b"` and `"Apache License 2.0"`.
  - `test("contributor agreement allows relicensing")`: `CONTRIBUTING.md` includes `"relicense"`.
  - `test("generated and secret files are ignored")`: `.gitignore` lines include `web/public/runtime/`, `web/public/w3gent.network.json`, `web/public/agent-manifest.json`, `web/.official/`, `worker/.dev.vars`, `.env*`, `.claude/settings.local.json`, `*.blend`, `*.zip`, `**/node_modules/`, `assets/gauntlet/deliverables/`, `assets/gauntlet/source/original/`, `assets/gauntlet/preview/models/`. The large 3D source binaries (~180 MB) stay out of git; the GLB the site serves, `web/public/models/`, stays in.
  - `test("status tracker exists")`: `TRACK_H_STATUS.md` includes `"W3GENT public URL: https://w3gent.vercel.app"`.

- [ ] **Step 3: Run it to verify it fails**

Run: `node --test tests/repo.test.mjs`
Expected: FAIL (files missing)

- [ ] **Step 4: Create the files**
  - `NOTICE`: W3GENT copyright, plus the runtime attribution (repo, path, commit, license).
  - `CONTRIBUTING.md`: a short contributor licence agreement. Contributors grant the project owner the right to relicense their contributions, including under the Functional Source License.
  - `SECURITY.md`: report privately to the owner; no public issues for vulnerabilities.
  - `TRACK_H_STATUS.md`: copied from `assets/docs/W3GENT/TRACK_H_STATUS_TEMPLATE.md`, with URLs filled in (W3GENT `https://w3gent.vercel.app`, Provider A VoltParts, Provider B Mendwell) and status "G0 in progress".
  - `ci.yml`: Node 24, `npm ci` in `web/` and `worker/`, then `npm test`.
  - `README.md`: what W3GENT is (design §1), the repo layout (design §7.1) and how to build and test.

- [ ] **Step 5: Run the tests and verify they pass**

Run: `node --test tests/repo.test.mjs`
Expected: PASS, 5 tests

- [ ] **Step 6: Commit**

```bash
git add LICENSE NOTICE SECURITY.md CONTRIBUTING.md TRACK_H_STATUS.md .github README.md package.json .gitignore tests/repo.test.mjs docs/superpowers
git commit -m "chore: W3GENT repository baseline (Apache-2.0, CI, status tracker)"
```

- [ ] **Step 7: Commit the existing landing page and source assets as they are**

Run: `git add web assets .claude/launch.json && git status --short | grep -E "node_modules|\.next|\.blend|deliverables/" ; git commit -m "chore: add the existing W3GENT landing page and source assets"`
Expected: the grep prints nothing (no ignored paths staged); the commit succeeds. `web/` builds unchanged (`npm --prefix web run build` passes before Task 5 changes the build script).

---

### Task 2: Worker with workspaces and activity

**Files:**
- Create: `worker/package.json`, `worker/wrangler.toml`, `worker/migrations/0001_foundation.sql`, `worker/src/index.js`, `worker/src/http.js`, `worker/src/crypto.js`, `worker/src/workspace.js`, `worker/src/activity.js`
- Create: `worker/tests/d1-stub.mjs` (copy of `provider-sites/backend-worker/tests/d1-stub.mjs`), `worker/tests/helpers.mjs`, `worker/tests/workspace.test.mjs`, `worker/tests/activity.test.mjs`

**Interfaces:**
- Consumes: `safeEqual(a, b): Promise<boolean>` from `provider-sites/backend-worker/src/crypto.js`, copied verbatim to `worker/src/crypto.js`.
- Produces, as Worker HTTP routes:
  - Every route except `/health` requires the header `x-demo-auth: <BACKEND_KEY>`, else `403 {ok:false, reason:"Unauthorized backend request."}`.
  - Every `/workspace/*` and `/activity` route requires `x-workspace-secret`. If it's missing or malformed, the route returns `401 {ok:false, reason:"workspace_cookie_missing"}`.
  - `GET /health` → `{ok:true, service:"w3gent-api"}`
  - `POST /workspace/ensure` → `{ok:true, workspaceId:"ws_<16 hex>", created:boolean}`
  - `GET /workspace/state` → `{ok:true, workspace:{id, createdAt}, counts:{activity:number}}`
  - `GET /activity?limit=n` (1–100, default 50) → `{ok:true, items:[{id, kind, detail, at}]}`, newest first
- Produces, as JS functions (`worker/src/workspace.js`):
  - `validSecret(s: unknown): boolean`, true for `/^[A-Za-z0-9_-]{43}$/`
  - `hashSecret(s: string): Promise<string>`, SHA-256 lowercase hex
  - `ensureWorkspace(db, secret, nowIso): Promise<{id: string, created: boolean}>`
  - `resolveWorkspace(db, secret, nowIso): Promise<{id: string, createdAt: string} | null>`, which also updates `last_seen`
- Produces, as JS functions (`worker/src/activity.js`):
  - `sanitizeDetail(obj: object): object` drops keys matching `/key|token|secret|password|auth|cookie|email|phone|proof/i`. String values are cut at 200 chars with a trailing `…`, at most 20 keys are kept, and nested objects are dropped.
  - `recordActivity(db, workspaceId, kind: string, detail: object, nowIso): Promise<void>`
  - `listActivity(db, workspaceId, limit): Promise<Array<{id, kind, detail, at}>>`

- [ ] **Step 1: Write the migration** `0001_foundation.sql`
  - `workspaces(id TEXT PRIMARY KEY, secret_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, last_seen TEXT NOT NULL)`
  - `activity(id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL REFERENCES workspaces(id), kind TEXT NOT NULL, detail TEXT NOT NULL, at TEXT NOT NULL)` with an index on `(workspace_id, at DESC)`
  - `rate_limits(bucket TEXT, key TEXT, count INTEGER, day TEXT, PRIMARY KEY(bucket,key))`, the same shape as the providers'

- [ ] **Step 2: Write the failing tests**
  - `workspace.test.mjs`, using `callWorker(worker, env, method, path, {headers, auth})` from `helpers.mjs` (adapted from the providers' helper; `env()` builds `{DB, BACKEND_KEY}` on the D1 stub with the migration applied):
    - `"rejects calls without the backend key"`: `GET /workspace/state` with `auth:null` → 403
    - `"rejects a missing or malformed workspace secret"`: no header → 401 with `reason` `"workspace_cookie_missing"`; header `"short"` → 401
    - `"ensure creates once and is idempotent"`: two ensures with secret `S` (43 chars) → first `created:true`, second `created:false`, same `workspaceId` matching `/^ws_[0-9a-f]{16}$/`
    - `"concurrent ensures with one secret make one row"`: `Promise.all` of 5 ensures → `SELECT COUNT(*) FROM workspaces` = 1, and all `workspaceId`s equal
    - `"two secrets are isolated"`: ensure with `S1` and `S2` → different ids; `GET /workspace/state` with `S2` returns `S2`'s id
    - `"stores only the hash"`: the raw table never contains `S`; `secret_hash` = `await hashSecret(S)`
  - `activity.test.mjs`:
    - `"ensure records workspace.created once"`: after two ensures, `/activity` has exactly one item with `kind:"workspace.created"`
    - `"sanitizeDetail removes secrets and truncates"`: `{apiKey:"x", token:"y", email:"a@b.c", note:"z".repeat(300), nested:{a:1}}` → `{note: 200 chars ending in "…"}`
    - `"activity is per workspace"`: an item recorded for `S1` doesn't appear for `S2`
    - `"limit is clamped"`: `limit=500` → at most 100 items; `limit=abc` → 50

- [ ] **Step 3: Run them to verify they fail**

Run: `npm --prefix worker test`
Expected: FAIL (`src/index.js` missing)

- [ ] **Step 4: Implement `worker/src/index.js`, `workspace.js`, `activity.js` and `http.js`**
  - `http.js` exports `json(obj, status=200, cors=false)` and `err(reason, status=400)`, the same as the providers'.
  - `ensureWorkspace` uses `INSERT OR IGNORE`, then `SELECT` by hash, so concurrent calls converge. `created` is true only when the insert changed one row.
  - Ids come from `crypto.getRandomValues` (8 bytes → hex).
  - `wrangler.toml`: `name = "w3gent-api"`, `main = "src/index.js"`, `compatibility_date = "2026-10-01"`, `keep_vars = false`, D1 binding `DB` → `w3gent` (`database_id` is filled in during Task 9), `migrations_dir = "migrations"`. The secrets list is a comment only.
  - `worker/package.json`: `"type":"module"`, `"test":"node --test tests/*.test.mjs"`, devDependency `wrangler`.

- [ ] **Step 5: Run the tests and verify they pass**

Run: `npm --prefix worker test`
Expected: PASS, 10 tests

- [ ] **Step 6: Commit**

```bash
git add worker
git commit -m "feat(worker): workspaces and activity on D1"
```

---

### Task 3: Free AI route in the Worker

**Files:**
- Create: `worker/src/llm.js` (adapted from `provider-sites/backend-worker/src/llm.js`), `worker/src/limits.js` (copied verbatim), `worker/tests/llm.test.mjs` (adapted from the providers' `llm.test.mjs`)
- Modify: `worker/src/index.js` (add the routes), `worker/wrangler.toml` (vars)

**Interfaces:**
- Consumes: `hit(db, bucket, key, limit, day)` and `utcDay(ms)` from `limits.js`.
- Produces:
  - `GET /llm/v1/models` → OpenAI-style model list containing `FREE_MODELS`
  - `POST /llm/v1/chat/completions` → streamed upstream reply, or `{ok:false, reason}` with status 429/503/502/400
  - Vars: `FREE_LLM_ENABLED="true"`, `FREE_MODELS="nvidia/nemotron-3.5-super-vl-120b-a12b"`, `LLM_IP_10MIN="40"`, `LLM_IP_DAY="300"`, `LLM_SITE_DAY="3000"`, `LLM_UPSTREAM="https://integrate.api.nvidia.com/v1/chat/completions"`
  - Secret: `NVIDIA_API_KEY`

- [ ] **Step 1: Write the failing tests** in `llm.test.mjs`. Port every case from the providers' file; reasons must keep the same wording, since visitors see it. Add:
  - `"upstream URL comes from LLM_UPSTREAM"`: a stubbed `globalThis.fetch` records the URL; with `LLM_UPSTREAM:"http://127.0.0.1:9/v1/chat/completions"` the call goes there
  - `"max_tokens is capped at 1024"`: a body with `max_tokens: 5000` reaches upstream as `1024`
  - `"quota reason is readable"`: the 41st call from one IP within 10 min → 429 with a `reason` containing `"free demo AI"`
  - `"disabled switch"`: `FREE_LLM_ENABLED:"false"` → 503 with a `reason` containing `"Add your own key"`

- [ ] **Step 2: Run them to verify they fail**

Run: `npm --prefix worker test`
Expected: FAIL (routes missing)

- [ ] **Step 3: Implement**
  - Copy the providers' `llm.js` and replace the `NVIDIA_CHAT` constant with `env.LLM_UPSTREAM || NVIDIA_CHAT`.
  - Wire `/llm/v1/models` and `/llm/v1/chat/completions` into `index.js` behind the backend-key check. These routes don't require a workspace.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `npm --prefix worker test`
Expected: PASS (all ported cases plus the 4 new ones)

- [ ] **Step 5: Commit**

```bash
git add worker
git commit -m "feat(worker): free demo AI route with limits"
```

---

### Task 4: Same-origin API proxy in `web/`

**Files:**
- Create: `web/src/server/backend.js`, `web/src/server/llm-proxy.js`, `web/src/app/api/[...route]/route.ts`, `web/src/app/api/llm/v1/[...path]/route.ts`, `web/tests/backend.test.mjs`, `web/tests/llm-proxy.test.mjs`
- Modify: `web/package.json` (add `"test": "node --test tests/*.test.mjs"`)

**Interfaces:**
- Consumes: the Worker routes from Tasks 2 and 3.
- Produces (`web/src/server/backend.js`, plain JS so `node:test` imports it directly):
  - `WORKSPACE_COOKIE = "w3g_ws"`
  - `backendConfig(env = process.env): {base: string, auth: string} | null`, read from `BACKEND_URL` and `BACKEND_AUTH`
  - `readWorkspaceSecret(request: Request): string | null`
  - `newWorkspaceSecret(): string` (32 random bytes, base64url)
  - `workspaceCookie(secret: string): string`, the full `Set-Cookie` value from the Global Constraints
  - `ALLOWED_ROUTES: Array<{method: "GET"|"POST", path: string}>`, initially `POST workspace/ensure`, `GET workspace/state`, `GET activity`. Later plans append to it.
  - `proxyApi(request: Request, routePath: string, {env, fetchImpl = fetch}): Promise<Response>`
- Produces (`web/src/server/llm-proxy.js`):
  - `proxyLlm(request: Request, path: string, {env, fetchImpl = fetch, deadlineMs = 57000}): Promise<Response>`
- Route files are thin wrappers:
  - `GET`/`POST` call `proxyApi(req, (await params).route.join("/"), {env: process.env})`.
  - The LLM route also exports `maxDuration = 60` and `dynamic = "force-dynamic"`.

- [ ] **Step 1: Write the failing tests**
  - `backend.test.mjs` (with a fake `fetchImpl` that records calls):
    - `"unknown routes are 404 and never forwarded"`: `GET admin`, `GET ../llm`, `POST workspace/state` → 404, 0 calls
    - `"POST requires same origin"`: an `Origin` header for another site → 403, 0 calls
    - `"ensure mints a cookie when missing"`: `POST workspace/ensure` without a cookie → forwarded with an `x-workspace-secret` of 43 chars; the response carries `Set-Cookie` starting with `w3g_ws=` and containing `HttpOnly`, `Secure`, `SameSite=Lax`
    - `"state without cookie is 401"`: `GET workspace/state` without a cookie → `401 {reason:"workspace_cookie_missing"}`, 0 calls
    - `"client-sent backend headers are stripped"`: a request with `x-demo-auth: evil` and `x-workspace-secret: evil`, plus a valid cookie → the forwarded headers carry `BACKEND_AUTH` and the cookie's secret, never `evil`
    - `"body over 256 KB is 413"`
    - `"backend unset is 503 with reason \"backend_unavailable\""`
    - `"responses are no-store"`: `cache-control: no-store`
  - `llm-proxy.test.mjs`:
    - `"POST from another origin is 403"`
    - `"non-JSON is 415"`
    - `"stream passes through"`: the upstream body bytes are relayed unchanged with `content-type: text/event-stream`
    - `"deadline gives 504 before headers"`: `deadlineMs: 50` with a never-resolving fetch → 504 with `reason` containing `"took too long"`
    - `"client IP is forwarded"`: the `x-forwarded-for` first entry becomes `x-client-ip`

- [ ] **Step 2: Run them to verify they fail**

Run: `npm --prefix web test`
Expected: FAIL (modules missing)

- [ ] **Step 3: Implement both modules and the two route files**
  - Same-origin check: `new URL(request.url).origin === request.headers.get("origin")`.
  - Forward to `new URL("/" + routePath, base)`, preserving the query string.
  - Port the providers' `api/llm.js` logic to Web `Request`/`Response` streams.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `npm --prefix web test`
Expected: PASS, 13 tests

- [ ] **Step 5: Commit**

```bash
git add web/src/server web/src/app/api web/tests web/package.json
git commit -m "feat(web): same-origin API and free-AI proxy with workspace cookie"
```

---

### Task 5: W3GENT's agent network, manifest and the build that vendors the runtime

**Files:**
- Create: `web/agent/build-agent.mjs`, `web/agent/patches/patch-foundation.mjs` (copied verbatim from `provider-sites/shared/patch-foundation.mjs`), `web/agent/agent-manifest.template.json`, `web/public/w3gent.hocon`, `web/public/links.json`, `web/tests/agent-build.test.mjs`, `web/tests/conformance.test.mjs`
- Modify: `web/package.json` scripts: `"build:agent": "node agent/build-agent.mjs"`, `"build": "node agent/build-agent.mjs && next build"`, `"dev": "node agent/build-agent.mjs && next dev"`

**Interfaces:**
- Consumes: `applyFoundation(runtimeDir: string): void` from `patches/patch-foundation.mjs`.
- Produces (`build-agent.mjs`):
  - `RUNTIME_PIN = "e34299792cb85f6eb27fed896fdedf65880b458b"`
  - `renderManifest(templateText: string, origin: string): string`, which replaces every `{{ORIGIN}}`, then parses the JSON to validate it
  - `buildAgent({webRoot, origin = process.env.W3GENT_ORIGIN || "https://w3gent.vercel.app", offlineDir?}): void`. Steps:
    1. fetch the pin into `web/.official` (or copy from `offlineDir`, used by tests), with `GIT_CONFIG_*` setting `core.autocrlf=false`;
    2. verify `HEAD` equals the pin;
    3. copy `skills/agentify-website/runtime` → `public/runtime`, plus the pizza example's `runner.js` and `cruse.js`, as the providers' `build.mjs` does;
    4. normalize CRLF→LF in `public/runtime/*.js`;
    5. `applyFoundation(public/runtime)`;
    6. write `public/agent-manifest.json` from the template;
    7. run `skills/agentify-website/scripts/build_network.mjs public/w3gent.hocon --manifest public/agent-manifest.json`, then the same with `--check`.
  - Running it as a script calls `buildAgent({webRoot: process.cwd()})`.

- [ ] **Step 1: Write the failing tests** in `agent-build.test.mjs`. Use `offlineDir` = `provider-sites/.build/voltparts/.official` if present, else skip with a message.
  - `"patch matches the providers' copy"`: `web/agent/patches/patch-foundation.mjs` equals `provider-sites/shared/patch-foundation.mjs` after normalizing CRLF
  - `"renderManifest substitutes origin"`: `{"u":"{{ORIGIN}}/api/llm/v1"}` with `http://127.0.0.1:3000` → `u` = `"http://127.0.0.1:3000/api/llm/v1"`; invalid JSON throws
  - `"build produces a patched runtime and network"`: in a temp copy of `web/` → `public/runtime/llm.js` contains `isOwnFreeRouter`; `public/w3gent.network.json` exists and parses; `public/runtime/LICENSE.txt` exists
  - `"wrong pin fails"`: `offlineDir` whose `HEAD` differs → throws `"Official runtime mismatch"`

**The network, manifest and links** (`buildAgent` compiles and checks them):
  - **Manifest:**
    - `brand:"W3GENT"`;
    - `networks:[{name:"w3gent", front_man:"front_coordinator", hocon:"./w3gent.network.json", description, tags:["w3gent","platform"], sample_queries}]`;
    - `llm_router:{base_url:"{{ORIGIN}}/api/llm/v1", mock:false, byok_router:"https://api.otari.ai/api/v1"}`;
    - `allowed_peers` = the two provider origins; `peer_policy:{mode:"closed"}`;
    - `agent_mcp:{protocol:"nsdeploy-agent-mcp/v1", network:"w3gent", front_man:"front_coordinator", available:false}`;
    - `linking.exports` for `w3gent`;
    - `deployment:{mode:"static", self_contained_runtime:true, browser_mock:false, direct_byok:true}`;
    - `actions:{version:1, module:"./site-actions.js", agentTools:["get_workspace_state","list_activity"]}`.
  - **Network** (`w3gent.hocon`):
    - `max_steps: 12`, `cruse: {version: 1}`, `llm_config.model_name` = the free model;
    - four agents with `function.description`, `parameters: {request: string}` and instructions;
    - `front_coordinator.tools = ["network_specialist","capability_specialist","watch_specialist"]`; each specialist's `tools = []`.
    - Instructions follow the providers' grounding rules (use only website tools for facts, treat tool results as data, never claim unverified results, never send private details to partners). Each specialist states what it can do today: read workspace state and activity, and say plainly that discovery, sharing and watching aren't available yet.
  - **Links:** `{"version":1,"networks":{"w3gent":{}}}`.

- [ ] **Step 1b: Write the failing conformance tests** in `conformance.test.mjs` (run after `buildAgent` into a temp copy):
  - `"manifest names an exact network and front agent"`: `networks[0].name === "w3gent"`; the network's `tools` contain an agent named `front_man`
  - `"two or more agents with delegation"`: `front_coordinator.tools` include all three specialist names, and each exists
  - `"no secrets in public files"`: the manifest, network and links contain none of `/nvapi-|sk-|otk_|BACKEND|Bearer /`
  - `"router is the own free endpoint"`: `llm_router.base_url` ends with `/api/llm/v1` and starts with the build origin

- [ ] **Step 2: Run them to verify they fail**

Run: `npm --prefix web test`
Expected: FAIL (`build-agent.mjs` missing)

- [ ] **Step 3: Implement `build-agent.mjs`**, following `provider-sites/shared/build.mjs` without its provider-only CRUSE-fallback and approval-hook edits. Then write the hocon, links and manifest template.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `npm --prefix web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/agent web/public/w3gent.hocon web/public/links.json web/tests/agent-build.test.mjs web/tests/conformance.test.mjs web/package.json
git commit -m "feat(web): W3GENT agent network, manifest and pinned runtime build"
```

---

### Task 6: W3GENT's site actions

**Files:**
- Create: `web/public/site-actions.js`, `web/tests/site-actions.test.mjs`

**Interfaces:**
- Consumes: `GET /api/workspace/state` and `GET /api/activity` (Task 4).
- Produces: `export function registerActions(registry)`, which registers:
  - `get_workspace_state`: effect `read`; `inputSchema {type:"object", properties:{}, additionalProperties:false}`; calls `fetch("/api/workspace/state", {cache:"no-store", credentials:"same-origin"})`, returns the JSON, and on a non-OK response returns `{ok:false, reason}`.
  - `list_activity`: effect `read`; `inputSchema {limit: integer 1–100}`; calls `/api/activity?limit=n`.
  - Descriptions say what the data is and that it belongs to this browser's workspace.

- [ ] **Step 1: Write the failing tests** (stub `globalThis.fetch`):
  - `"registers exactly the two read actions"`: names and `effect:"read"`
  - `"state action returns backend JSON"`
  - `"backend failure becomes ok:false with reason"`: a fetch returning 503 `{reason:"backend_unavailable"}` → `{ok:false, reason:"backend_unavailable"}`
  - `"limit is passed through"`: `{limit: 5}` → URL ends `?limit=5`
  - `"every agentTools action is registered"`: read `web/agent/agent-manifest.template.json` → its `actions.agentTools` ⊆ the registered names

- [ ] **Step 2: Run them to verify they fail**

Run: `npm --prefix web test`
Expected: FAIL

- [ ] **Step 3: Implement `site-actions.js`** as a plain browser ES module with no imports.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `npm --prefix web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/public/site-actions.js web/tests/site-actions.test.mjs
git commit -m "feat(web): W3GENT read actions for workspace state and activity"
```

---

### Task 7: Headers, CORS and CSP

**Files:**
- Create: `web/src/middleware.ts`, `web/src/server/security-headers.js`, `web/tests/headers.test.mjs`
- Modify: `web/next.config.ts`, `web/src/app/layout.tsx` (reads the nonce)

**Interfaces:**
- Produces (`security-headers.js`):
  - `PUBLIC_AGENT_PATHS` (regex list: `/agent-manifest.json`, `/*.network.json`, `/links.json`, `/.well-known/*`)
  - `ROUTER_ORIGINS`: the providers' `connect-src` list (Otari ×2, OpenRouter, OpenAI, Anthropic, Groq, Google AI, `https://w3gent-nvidia-router.vercel.app`)
  - `PROVIDER_ORIGINS`: the two provider origins
  - `buildCsp(nonce: string): string`:
    - `default-src 'self'`
    - `script-src 'self' 'nonce-<n>' 'strict-dynamic' 'wasm-unsafe-eval'` (the landing's gauntlet loads a meshopt WebAssembly decoder; `gauntletStage.ts`)
    - `style-src 'self' 'unsafe-inline'`
    - `img-src 'self' data: blob:`
    - `font-src 'self' data:`
    - `worker-src 'self' blob:`
    - `connect-src 'self' <ROUTER_ORIGINS> <PROVIDER_ORIGINS>`
    - `frame-src 'self' <PROVIDER_ORIGINS>`
    - `object-src 'none'`
    - `base-uri 'self'`
    - `form-action 'self'`
    - `frame-ancestors 'none'`
  - `staticHeaders()`: the Next `headers()` entries:
    - `Access-Control-Allow-Origin: *` on `PUBLIC_AGENT_PATHS` only;
    - `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()` on all paths.
- The middleware sets a fresh nonce per request (16 random bytes, base64), passes it to Next through `x-nonce`, and sets the `Content-Security-Policy` header. It skips the static agent files and `/runtime/*`, which get CORS/nosniff only.

- [ ] **Step 1: Write the failing tests**
  - `"CORS only on public agent files"`: `staticHeaders()` gives `/agent-manifest.json` ACAO `*`, and `/app` none
  - `"CSP has no unsafe-inline scripts and denies framing"`: `buildCsp("abc")` contains `'nonce-abc'` and `frame-ancestors 'none'`, and doesn't match `/script-src[^;]*'unsafe-inline'/`
  - `"providers allowed for frames and fetch"`: both provider origins appear in `frame-src` and `connect-src`

- [ ] **Step 2: Run them to verify they fail**

Run: `npm --prefix web test`
Expected: FAIL

- [ ] **Step 3: Implement** the module, the middleware and the `next.config.ts` `headers()` that uses `staticHeaders()`. The root layout reads `x-nonce` (via `headers()`) and passes it to any inline script Next needs.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `npm --prefix web test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/middleware.ts web/src/server/security-headers.js web/next.config.ts web/tests/headers.test.mjs web/src/app/layout.tsx
git commit -m "feat(web): CORS for public agent files and nonce-based CSP"
```

---

### Task 8: App shell, agent panel and browser tests

**Files:**
- Create:
  - `web/src/app/app/layout.tsx`, `web/src/app/app/page.tsx` (Overview), `web/src/app/app/activity/page.tsx`, `web/src/app/app/settings/page.tsx`, `web/src/app/app/docs/page.tsx`
  - `web/src/components/app/AppNav.tsx`, `web/src/components/app/AgentPanel.tsx`, `web/src/components/app/useWorkspace.ts`
  - `web/e2e/stub-router.mjs`, `web/e2e/playwright.config.ts`, `web/e2e/foundation.spec.ts`
- Modify: `web/src/content/site.ts` (`STUDIO_URL = "/app"`), `web/package.json` (`"e2e": "playwright test -c e2e/playwright.config.ts"`, devDependency `@playwright/test`)

**Interfaces:**
- Consumes: `/api/workspace/ensure`, `/api/workspace/state`, `/api/activity`; the runtime's `boot(selector, {originUrl, sandboxWorkerUrl})`, which returns `{trace}`, whose `event` carries `detail.kind`/`detail.phase`.
- Produces:
  - `useWorkspace(): {status: "loading"|"ready"|"no_cookie"|"backend_unavailable", workspace?: {id, createdAt}, counts?: {activity}, refresh(): Promise<void>}`. It calls ensure once, then state. A 401 maps to `no_cookie`; a 503 or a network error maps to `backend_unavailable`.
  - `AgentPanel`: mounts `<div id="w3gent-agent">` and runs `import(/* webpackIgnore: true */ "/runtime/index.js")`, then `boot("#w3gent-agent", {originUrl: location.origin + "/", sandboxWorkerUrl: location.origin + "/runtime/sandbox-worker.js"})`. If the import fails, it shows "W3GENT's agent couldn't start. The rest of the app still works." The chat's own error lines (quota, upstream) come from the runtime and must stay visible.
  - `AppNav` items in this plan: Overview, Activity, Settings, Docs. Nothing else.
  - **Overview:** workspace created date and activity count, matching `get_workspace_state`; a short first-run note; links to the public agent files.
  - **Activity:** a list from `/api/activity`.
  - **Settings:** notes that AI model settings live in the agent panel (the runtime's ⚙ panel), plus "Clear this browser's workspace", which calls `POST /api/workspace/forget`.
    - Add `POST workspace/forget` to `ALLOWED_ROUTES`. The proxy's response also carries `Set-Cookie: w3g_ws=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` (the cookie is httpOnly, so only the server can clear it).
    - The Worker route `POST /workspace/forget` deletes the workspace's activity and its workspace row, then returns `{ok:true}`.
  - **Docs:** what works today, the security model in brief, and links to the spec files.
  - **States:** `no_cookie` shows "W3GENT needs a first-party cookie to keep your workspace" (Review Focus 1); `backend_unavailable` shows "Backend unavailable — W3GENT's public agent files still work" (Review Focus 4).
  - `stub-router.mjs`: an OpenAI-compatible SSE server on `127.0.0.1:8789`, `/v1/chat/completions`. For each request, read the offered tool names and the messages:
    1. If a tool named `network_specialist` is offered and no tool result for it exists yet, stream a tool call to it with `{request:"workspace state"}`.
    2. Else, if a tool named `website_get_workspace_state` is offered and no result exists, stream that call with `{}`.
    3. Else stream text `"Workspace <id> has <n> activity items."`, using the id and count parsed from the last tool result.
  - `playwright.config.ts` starts three web servers:
    - the stub router;
    - `wrangler dev --local --port 8788` in `worker/`, with `.dev.vars` written by a setup script: `BACKEND_KEY=test-key-…`, `NVIDIA_API_KEY=stub`, `LLM_UPSTREAM=http://127.0.0.1:8789/v1/chat/completions`; local migrations applied first;
    - `next build && next start -p 3100` with `W3GENT_ORIGIN=http://localhost:3100`, `BACKEND_URL=http://127.0.0.1:8788`, `BACKEND_AUTH=test-key-…`.

- [ ] **Step 1: Write the failing browser tests** in `foundation.spec.ts`:
  - `"public agent files are served with CORS"`: `request.get("/agent-manifest.json")` → 200 and `access-control-allow-origin: *`; the same for `/w3gent.network.json` and `/links.json`
  - `"Launch Studio opens the app"`: on `/`, click the first link named "Launch Studio" → URL `/app`, heading "Overview" visible
  - `"agent delegates and reads real workspace state"`:
    - on `/app`, type "What is in my workspace?" in the agent chat and send;
    - expect the reply text to contain the workspace id shown on Overview;
    - expect the runtime's agent-activity list to show `network_specialist` and `get_workspace_state`;
    - expect the stub router's request log (exposed at `GET 127.0.0.1:8789/log`, headers and bodies) not to contain the browser's `w3g_ws` cookie value or the `BACKEND_AUTH` value. Only the Worker's own upstream key (`stub`) may appear.
  - `"landing renders with no CSP violations"`: open `/`, wait for the hero, and collect `securitypolicyviolation` events plus console errors → none
  - `"no cookie shows the cookie message"`: a context with cookies blocked (`context.route` strips `Set-Cookie` on `/api/workspace/ensure`) → the text "needs a first-party cookie" is visible
  - `"backend down keeps public files"`: with `BACKEND_URL` pointing at a closed port (a second project with its own `next start` on 3101) → `/agent-manifest.json` 200, `/runtime/index.js` 200, and `/app` shows "Backend unavailable"
  - `"quota reason reaches the chat"`: the stub router replies 429 `{ok:false, reason:"The free demo AI is busy"}` when the message contains "quota-test" → the chat shows "free demo AI"
  - `"activity lists workspace.created"`: open Activity → an item "workspace.created" is visible

- [ ] **Step 2: Run them to verify they fail**

Run: `npm --prefix web run e2e`
Expected: FAIL (`/app` 404)

- [ ] **Step 3: Implement** the pages, components and hook, the `forget` route (web allowlist + Worker route + Worker test `"forget deletes the workspace and its activity"`), and the stub router and config. App styling uses the landing tokens and fonts. Navigation is keyboard-reachable, with visible focus.

- [ ] **Step 4: Run all tests and verify they pass**

Run: `npm test && npm --prefix web run e2e`
Expected: PASS (unit and browser)

- [ ] **Step 5: Commit**

```bash
git add web worker
git commit -m "feat(web): app shell with W3GENT agent panel and browser tests"
```

---

### Task 9: Deploy and verify live

**Files:**
- Create: `web/scripts/smoke-live.mjs`, `docs/evidence/plan-01/README.md`
- Modify: `worker/wrangler.toml` (`database_id`), `TRACK_H_STATUS.md`

**Interfaces:**
- Produces: `node web/scripts/smoke-live.mjs [origin]` (default `https://w3gent.vercel.app`). It prints one line per check and exits non-zero on any failure. Checks:
  - the manifest, network and links each return 200, JSON, and ACAO `*`;
  - the network has `front_coordinator` and three specialists;
  - `/runtime/index.js` returns 200;
  - `/api/llm/v1/models` lists the free model;
  - `/app` returns 200 with a `content-security-policy` that has `frame-ancestors 'none'`;
  - `POST /api/workspace/ensure` without a cookie returns `Set-Cookie: w3g_ws=…; HttpOnly; Secure; SameSite=Lax`.

- [ ] **Step 1: Create the D1 database and apply migrations**

Run: `cd worker && npx wrangler d1 create w3gent` → copy the `database_id` into `wrangler.toml`; then `npx wrangler d1 migrations apply DB --remote`
Expected: `0001_foundation.sql` applied

- [ ] **Step 2: Owner sets the secrets** (the owner types them; the assistant never sees the values)

Run (owner):
- `npx wrangler secret put NVIDIA_API_KEY`
- `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`, whose output the owner uses as `BACKEND_KEY` via `npx wrangler secret put BACKEND_KEY` and as Vercel env `BACKEND_AUTH`

Expected: both secrets listed by `npx wrangler secret list` (names only)

- [ ] **Step 3: Deploy the Worker**

Run: `cd worker && npx wrangler deploy`
Expected: `w3gent-api` deployed with a `workers.dev` URL; `curl <url>/health` → `{"ok":true,"service":"w3gent-api"}`

- [ ] **Step 4: Create the Vercel project and deploy a preview**
  - Project name `w3gent`, root `web/`.
  - Env: `BACKEND_URL` = the Worker URL, `BACKEND_AUTH` (owner), `W3GENT_ORIGIN=https://w3gent.vercel.app`.
  - Then `cd web && npx vercel deploy`. Delete any `.env.local` that `vercel link` writes.

Expected: a preview URL builds (the agent build log shows the pin verified and the network checked)

- [ ] **Step 5: Smoke the preview, then promote**

Run: `node web/scripts/smoke-live.mjs <preview-url>`, which passes except for origin-bound checks; then `npx vercel promote <preview-url>` and `node web/scripts/smoke-live.mjs`
Expected: all checks PASS on `https://w3gent.vercel.app`

- [ ] **Step 6: Run Cognizant's partner check against W3GENT**

Run: `node provider-sites/.build/voltparts/.official/skills/agentify-website/scripts/check_partner.mjs https://w3gent.vercel.app/w3gent`, from the repo root
Expected: the check passes

- [ ] **Step 7: Browser check on production and evidence**
  - In a fresh browser, open `/app`, ask "What is in my workspace?", and confirm the reply names the Overview's workspace id and the trace shows `network_specialist`.
  - Save redacted screenshots and the command outputs to `docs/evidence/plan-01/`.
  - Update `TRACK_H_STATUS.md` with the gates now evidenced: H-01 (partial: app shell), H-02, H-03, H-05, FP-01, FP-02, FP-03, FP-04 (read).

- [ ] **Step 8: Commit**

```bash
git add worker/wrangler.toml web/scripts/smoke-live.mjs docs/evidence/plan-01 TRACK_H_STATUS.md
git commit -m "chore: deploy W3GENT foundation and record evidence"
```
