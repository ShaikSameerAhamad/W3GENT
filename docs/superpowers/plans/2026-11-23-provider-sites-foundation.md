# Provider Sites Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make VoltParts and Mendwell reproducible, conforming, free to use, and ready for W3GENT, with shared bookings, owner admin and a free AI path, without breaking the live sites or touching existing records.

**Architecture:** The two Vercel static sites (Cognizant runtime pinned at a fixed commit plus checked build-time patches) keep forwarding `/api/*` to one shared Cloudflare Worker (MODE `a`/`b`, one D1 database per site). New work:
- Worker: an LLM proxy that holds the NVIDIA key and enforces the limits, and admin endpoints.
- Vercel: two new same-origin functions (`api/llm.js`, `api/admin.js`).
- Runtime patch: lets the page call its own `/api/llm/` without a key, and adds NVIDIA to the provider presets, using the owner's existing relay.
- Bridge: write windows for the shared bookings, plus admin pages.

**Tech Stack:** Node ≥22 (Vercel `24.x`), plain ES modules, no frameworks; Cloudflare Workers + D1 (wrangler); Vercel serverless functions (Node); `node:test`, `node:sqlite` for the D1 stand-in.

**Spec:** `docs/superpowers/specs/2026-11-23-provider-sites-foundation-design.md`

## Global Constraints

- Upstream runtime pin: `e34299792cb85f6eb27fed896fdedf65880b458b`. Never edit `public/runtime/`, `bridge/action-bridge.html`, `bridge/agent-manifest.json`, `*.network.json` or the discovery files by hand. Runtime changes happen only in patch scripts that **throw if their needle is missing**.
- Production origins: `https://voltparts-agentic.vercel.app` (MODE `a`, D1 `w3gent_voltparts`), `https://mendwell-agentic.vercel.app` (MODE `b`, D1 `w3gent_mendwell`). Relay: `https://w3gent-nvidia-router.vercel.app/api`.
- Free model: `nvidia/nemotron-3.5-super-vl-120b-a12b` (the only `FREE_MODELS` entry). Upstream `https://integrate.api.nvidia.com/v1`.
- Limits: `max_tokens` ≤ 1024 (default 1024), `n` = 1; per IP 40 calls / 10 min and 300 / day; per site 3,000 / day; admin login 5 per 15 min per IP; admin session 2 h; request body ≤ 256 KB.
- Messages, copied exactly:
  - 429: `The free demo AI is busy or at its limit. Try again later, or add your own key in AI model settings.`
  - 503 off: `The free demo AI is turned off. Add your own key in AI model settings.`
- Secrets (`BACKEND_KEY`, `NVIDIA_API_KEY`, `ADMIN_PASSWORD`, `ADMIN_SESSION_KEY`) never appear in files, logs, responses, test output or chat. Generated secrets are piped straight into `wrangler`/`vercel`.
- Production D1: additive migrations only. Never `DELETE`/`UPDATE` existing reservations or appointments.
- Shared writes: `callerOrigins` are exact origins, **never `"*"`**. Shared reads keep `"*"`.
- Prices are whole INR (`1250` = `₹1,250`). Time zone `Asia/Kolkata`. Booking dates = the 10 days after today (IST).
- Commits go on branch `feat/provider-foundation`, staging only `provider-sites/`, `nvidia-relay/`, `docs/superpowers/`. Never stage `assets/`, `web/` or `.claude/`.

## Review Focus

1. **NVIDIA stalls or streams past the function limit.** The visitor should get a clear failure, not a chat that hangs forever. Pinned in Task 3 (`upstream timeout → 504`) and Task 5 (`stream aborted ends the response`).
2. **A visitor switches between their own key and the free path.** A saved key must route to their provider; with no key or a cleared one, the chat must return to the free endpoint. Pinned in Task 6 (`selectTopRouter` cases).
3. **Very large conversations.** A body over 256 KB, or more than 120 messages, must be refused with 413/400 before anything reaches NVIDIA or counts against a quota. Pinned in Task 5 and Task 3.
4. **Owner blocks an invalid or already-booked slot.** A date outside the 10-day window, a time not on the list, or a booked slot must be refused with a clear reason. Pinned in Task 4.
5. **A request reaches the Worker with no client IP.** It must still be limited, in one shared `unknown` bucket, and not skip the limit. Pinned in Task 3.

---

### Task 1: Repository, shared files and a fixed build chain

**Files:**
- Create: `provider-sites/package.json` (workspace scripts only), `provider-sites/scripts/sync-shared.mjs`, `provider-sites/tests/shared-drift.test.mjs`, `provider-sites/shared/` (the files today identical in both sites: `build.mjs`, `patch-runtime.mjs`, `patch-followup.mjs`, `test-flow.mjs`, `public/site-actions.js`, `public/ux.js`, `public/ux.css`, `public/flow.js`, `public/app.js`, `public/agent.css`, `public/styles.css`)
- Modify: `provider-sites/{voltparts,mendwell}/package.json`, `provider-sites/{voltparts,mendwell}/vercel.json`, `provider-sites/.gitignore` (add `node_modules/`, `.wrangler/`, `.dev.vars`)
- Create: `nvidia-relay/` (contents of `W3GENT_NVIDIA_CORS_Relay_Source.zip/w3gent-nvidia-router/`, unchanged)

**Interfaces:**
- Produces: `node scripts/sync-shared.mjs` copies every file under `shared/` into both sites at the same relative path. `npm run check:drift` fails when a site copy differs from `shared/`. Each site's `npm run build` = `node build.mjs && node patch-runtime.mjs && node patch-followup.mjs && node patch-foundation.mjs && node test-flow.mjs` (`patch-foundation.mjs` arrives in Task 6; until then the chain stops before it).

- [ ] **Step 1:** `git switch -c feat/provider-foundation`. Confirm `git status` shows only untracked paths.
- [ ] **Step 2: Write the failing test** `shared-drift.test.mjs`. For every file under `shared/`, assert `readFileSync(site/<path>)` equals the shared copy, for both sites.
- [ ] **Step 3:** Run `node --test provider-sites/tests/shared-drift.test.mjs`. Expected: FAIL (`shared/` is empty or missing).
- [ ] **Step 4:** Populate `shared/` from `voltparts/`. Confirm with `cmp` that each file is byte-identical in `mendwell/` first; any file that differs stays per-site. Write `sync-shared.mjs`.
- [ ] **Step 5:** Run the drift test. Expected: PASS.
- [ ] **Step 6:** Set `"build"` in both site `package.json` files to the chain above (without `patch-foundation.mjs` for now), and add `"buildCommand": "npm run build"` to both `vercel.json` files.
- [ ] **Step 7:** Run `npm run build` in each site (needs git + network). Expected: `build_network.mjs` prints `OK` twice, `test-flow.mjs` prints `CRUSE handoff smoke tests passed…`, and `public/runtime/ui.js` contains `W3Flow`.
- [ ] **Step 8:** Copy the relay source into `nvidia-relay/` and run `node --test` there. Expected: 9 pass.
- [ ] **Step 9:** Run `npx vercel link --yes --project voltparts-agentic` (and `mendwell-agentic`, `w3gent-nvidia-router` in `nvidia-relay/`) with `--scope team_41gjjuf4TJ3X86fsz3FZdYJI`. Confirm `.vercel/` is ignored.
- [ ] **Step 10: Commit** `feat(provider-sites): import production source, shared files and fixed build chain`.

### Task 2: Worker into modules, with tests pinning today's behaviour

**Files:**
- Create: `provider-sites/backend-worker/src/index.js` (routing and auth), `src/catalog.js` (DEVICES, SERVICES, `normalize`, `findDevice`, `asPart`, `qPart`, `qRepair`, `dates`, `allowedTimes`, `slots`, moved unchanged from `index.js`), `src/http.js` (`json`, `err`), `src/crypto.js`, `wrangler.toml`, `migrations/0001_baseline.sql` (today's `schema.sql`), `seed-local.sql`, `tests/d1-stub.mjs`, `tests/business.test.mjs`
- Delete: `provider-sites/backend-worker/index.js` (after the move)

**Interfaces:**
- Produces:
  - `crypto.js`: `safeEqual(a: string, b: string): Promise<boolean>` (compares SHA-256 digests in constant time); `hmac(key: string, data: string): Promise<string>` (base64url); `hashId(secret: string, value: string): Promise<string>` (hex SHA-256 of `secret + ":" + value`).
  - `index.js`: `backendAuthorized(request, env): Promise<boolean>`, true when `x-demo-auth` matches `env.BACKEND_KEY` or (while it exists) `env.BACKEND_SECRET`.
  - `d1-stub.mjs`: `createD1(sqlFiles: string[]): D1Like` with `prepare(sql).bind(...).first()/all()/run()` and `batch(stmts)` (one `node:sqlite` transaction; `run()` returns `{meta:{changes}}`; `all()` returns `{results}`).
  - `callWorker(env, method, path, {body, headers}) → {status, json}`, a test helper in `tests/helpers.mjs`.
- `wrangler.toml`: `main = "src/index.js"`, `compatibility_date = "2026-10-01"`, `keep_vars = true`, `[env.voltparts] name = "w3gent-voltparts-api"`, D1 binding `DB` → `w3gent_voltparts` / `ab1b14dc-069a-4a51-be47-9f2df34539f9`, vars `MODE="a"`, `PARTNER="https://mendwell-agentic.vercel.app"`. `[env.mendwell]` mirrors it: `w3gent-mendwell-api`, `w3gent_mendwell` / `34a2d7e9-7a0c-484a-9c9f-1145b1e3a3e6`, `MODE="b"`, `PARTNER="https://voltparts-agentic.vercel.app"`.

- [ ] **Step 1:** Build `seed-local.sql` from the **public** `GET https://voltparts-agentic.vercel.app/api/catalog` (parts rows only, plus `meta.inventory_revision`). Never read reservations or appointments.
- [ ] **Step 2: Write the failing tests** in `business.test.mjs` against the current single-file Worker, imported through a temporary re-export:
  - `rejects requests without the backend key` → 403 `Unauthorized backend request.`
  - `public availability needs no key and sends CORS *`
  - `quote refuses quantity 0 and 4`
  - `reservation succeeds, decrements stock and bumps revision`
  - `same idempotencyKey returns alreadyProcessed with the same reference`
  - `stale expectedRevision is refused` → `Inventory changed. Refresh the quote before reserving.`
  - `out of stock is refused with available count`
  - `appointment succeeds; same slot again is refused` → `The requested slot is booked or this request was already processed.`
  - `date outside the 10 days is refused`
  - `accepts BACKEND_KEY and legacy BACKEND_SECRET`
- [ ] **Step 3:** Run `node --test provider-sites/backend-worker/tests/`. Expected: only the `BACKEND_KEY` test fails.
- [ ] **Step 4:** Split into the modules above, keeping the moved logic byte-for-byte, and add `backendAuthorized` with `safeEqual`.
- [ ] **Step 5:** Run the tests. Expected: all PASS.
- [ ] **Step 6:** Run `npx wrangler deploy --dry-run --env voltparts` (and `--env mendwell`). Expected: bundles with no errors.
- [ ] **Step 7: Commit** `refactor(worker): split into modules, pin behaviour with D1 tests`.

### Task 3: Rate limits and the free NVIDIA proxy in the Worker

**Files:**
- Create: `src/limits.js`, `src/llm.js`, `migrations/0002_foundation.sql`, `tests/llm.test.mjs`
- Modify: `src/index.js` (routes `GET /llm/v1/models`, `POST /llm/v1/chat/completions`, both behind `backendAuthorized`), `wrangler.toml` vars `FREE_LLM_ENABLED="true"`, `FREE_MODELS="nvidia/nemotron-3.5-super-vl-120b-a12b"`, `LLM_IP_10MIN="40"`, `LLM_IP_DAY="300"`, `LLM_SITE_DAY="3000"`

**Interfaces:**
- Produces:
  - `limits.js`: `hit(db, bucket: string, key: string, limit: number, day: string): Promise<{ok: boolean, count: number}>`, an atomic `INSERT … ON CONFLICT(bucket,key) DO UPDATE SET count=count+1 RETURNING count`; it also deletes rows with `day < today − 2`.
  - `llm.js`: `handleModels(env): Response` → `{object:"list", data:[{id, object:"model", owned_by:"nvidia"}]}`; `handleChat(request, env, {fetchImpl = fetch, now = Date.now}): Promise<Response>`.
- `0002_foundation.sql`:
  - `CREATE TABLE IF NOT EXISTS rate_limits(bucket TEXT, key TEXT, count INTEGER NOT NULL, day TEXT NOT NULL, PRIMARY KEY(bucket,key))`
  - (Mendwell) `CREATE TABLE IF NOT EXISTS blocked_slots(slot_at TEXT PRIMARY KEY, created_at TEXT NOT NULL)`
  - (VoltParts) `ALTER TABLE stock_events ADD COLUMN source TEXT DEFAULT 'reservation'`
  - Split per env if needed: `0002_voltparts.sql`, `0002_mendwell.sql`, `0002_common.sql`.
  - One `rate_limits` table serves both the LLM and admin-login limits (replaces the spec's `llm_usage` and `admin_logins`; naming is the builder's call per spec §8).

- [ ] **Step 1: Write the failing tests** `llm.test.mjs` (upstream mocked through `fetchImpl`):
  - `models lists only the free model`
  - `off switch` (`FREE_LLM_ENABLED="false"` or no `NVIDIA_API_KEY`) → 503 with the exact off message
  - `unknown model` → 400, upstream never called
  - `max_tokens 5000 is sent upstream as 1024; missing max_tokens becomes 1024; n forced to 1`
  - `Authorization upstream is Bearer NVIDIA_API_KEY and never appears in the response`
  - `41st call from one IP within 10 min` → 429 with the exact message
  - `301st call in a day` → 429
  - `3001st site call in a day` → 429, with different IPs
  - `missing x-client-ip uses the shared "unknown" bucket and is still limited` (Review Focus 5)
  - `messages over 120` → 400, no upstream call, no count (Review Focus 3)
  - `upstream timeout (fetchImpl never resolves, abort at 55 s via injected clock/signal)` → 504 `{"error":{"message":"The free demo AI took too long. Try again."}}` (Review Focus 1)
  - `upstream 429 maps to the 429 message`
  - `the stream body is passed through unchanged`
- [ ] **Step 2:** Run. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `limits.js` and `llm.js`. The IP key is `hashId(env.BACKEND_KEY ?? env.BACKEND_SECRET, ip || "unknown")`. Buckets are `ip10m:<floor(now/600000)>`, `ipday:<YYYY-MM-DD UTC>` and `siteday:<YYYY-MM-DD UTC>`. Limits are checked in order site → ip-day → ip-10m, after validation, before the upstream call. Abort upstream at 55 s. Store no prompt or response content and log none.
- [ ] **Step 4:** Run. Expected: all PASS.
- [ ] **Step 5: Commit** `feat(worker): free NVIDIA proxy with per-IP and per-site limits`.

### Task 4: Admin in the Worker (login, VoltParts stock, Mendwell slots)

**Files:**
- Create: `src/admin.js`, `tests/admin.test.mjs`
- Modify: `src/index.js` (routes `POST /admin/login`, `GET /admin/inventory` + `POST /admin/stock` (MODE a), `GET /admin/schedule` + `POST /admin/slots` (MODE b)), `src/catalog.js` (`slots()` and the appointment insert treat `blocked_slots` as taken)

**Interfaces:**
- Produces:
  - `issueToken(env, nowMs): Promise<{token, expiresAt}>`. The token is `base64url(JSON {site: env.MODE, exp})` + `.` + `hmac(env.ADMIN_SESSION_KEY, payload)`, with `exp = now + 7200000`.
  - `verifyToken(env, token, nowMs): Promise<boolean>`.
  - Admin routes need header `x-admin-token`, except login.
  - `POST /admin/login {password}` → `{ok:true, token, expiresAt}`, or 401 `{ok:false, reason:"Wrong password."}`, or 429 `{ok:false, reason:"Too many attempts. Try again in 15 minutes."}`.
  - `GET /admin/inventory` → `{ok, parts:[{sku,name,stock,revision}], events:[{sku,previous_stock,next_stock,changed_at,source}] (last 50), reservations:[{reference,sku,quantity,created_at,email}] (last 50, email masked "a***@domain")}`.
  - `POST /admin/stock {sku, stock (0–99 integer), expectedRevision}` → `{ok, sku, stock, revision}`, done as one batch (parts, meta, `stock_events` with `source='admin'`). A stale save → 409 `{ok:false, reason:"Stock changed since you loaded this page. Reload and try again."}`.
  - `GET /admin/schedule` → `{ok, dates:[…10], times:["09:30","11:00","14:00","16:30"], appointments:[{reference,serviceId,deviceId,slotAt}], blocked:[slotAt]}`.
  - `POST /admin/slots {date, time, blocked: boolean}` → `{ok, slotAt, blocked}`. A booked slot → 409 `{ok:false, reason:"That slot has an appointment and can't be blocked."}`.

- [ ] **Step 1: Write the failing tests** `admin.test.mjs`:
  - `login with the right password returns a token that verifies; wrong password 401`
  - `6th login attempt from one IP in 15 min → 429` (also 429 even with the right password)
  - `missing, tampered and expired tokens → 401`
  - `token from MODE b is rejected by MODE a`
  - `stock save updates stock, revision, inventory_revision and writes a stock_event with source admin`
  - `stock save with stale revision → 409 and changes nothing`
  - `stock -1, 100, 2.5 → 400`
  - `inventory masks emails and never returns proof`
  - `block a free slot → /api/slots shows it unavailable and booking it is refused`
  - `unblock restores it`
  - `block a booked slot → 409`
  - `block a date outside the 10 days or time "10:00" → 400` (Review Focus 4)
  - `public availability.json unchanged in shape` (keys `ok,currency,demo,revision,updatedAt,items`)
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement `admin.js` and the `catalog.js` changes (the appointment insert becomes `INSERT … SELECT … WHERE NOT EXISTS (SELECT 1 FROM blocked_slots WHERE slot_at=?)`; `changes !== 1` → `That slot isn't available.`). The password check uses `safeEqual`. The login limit uses `hit(db, "login15m:"+floor(now/900000), ipHash, 5, day)`.
- [ ] **Step 4:** Run. Expected: all PASS, and Task 2/3 tests still PASS.
- [ ] **Step 5: Commit** `feat(worker): owner admin for stock and slots`.

### Task 5: Vercel same-origin functions (free AI, admin) and routing

**Files:**
- Create: `provider-sites/shared/api/llm.js`, `provider-sites/shared/api/admin.js`, `provider-sites/tests/api-functions.test.mjs`, `provider-sites/tests/fake-http.mjs`
- Modify: both sites' `vercel.json` (rewrites before the catch-all: `/api/llm/v1/:path*` → `/api/llm?path=:path*`, `/api/admin/:route*` → `/api/admin?route=:route*`, `/admin` → `/admin.html`; `functions: {"api/llm.js": {"maxDuration": 60}}`). Run `sync-shared.mjs`.

**Interfaces:**
- Consumes: Worker routes from Tasks 3–4. Env `BACKEND_URL`, `BACKEND_AUTH`.
- Produces:
  - `api/llm.js` default handler:
    - `GET path=models` → forwards (no Origin needed)
    - `POST path=chat/completions` → requires `origin === "https://" + host`, JSON content type and body ≤ 262144 bytes; forwards to `${BACKEND_URL}/llm/v1/chat/completions` with `x-demo-auth` and `x-client-ip` (first `x-forwarded-for` value); streams the body back chunk by chunk, with `X-Accel-Buffering: no`
    - anything else → 404
  - `api/admin.js`:
    - `POST route=session {password}` → on ok sets `Set-Cookie: w3_admin=<token>; HttpOnly; Secure; SameSite=Strict; Path=/api/admin; Max-Age=7200`
    - `DELETE route=session` clears it
    - other routes need the cookie, and for POST a same-origin `Origin`; the cookie is forwarded as `x-admin-token`
    - the cookie and token never appear in JSON

- [ ] **Step 1: Write the failing tests** with fake `req`/`res` and a stubbed global `fetch`:
  - `llm POST from foreign Origin → 403, backend not called`
  - `llm POST body 300 KB → 413, backend not called` (Review Focus 3)
  - `llm POST forwards x-demo-auth and x-client-ip, streams 3 chunks in order`
  - `llm stream aborted by backend ends the response without throwing` (Review Focus 1)
  - `llm GET models works without Origin`
  - `admin session sets the HttpOnly cookie and the response body has no token`
  - `admin GET inventory without cookie → 401, backend not called`
  - `admin POST stock with cookie but foreign Origin → 403`
  - `admin DELETE session clears the cookie`
  - `existing api/index.js routes unchanged` (catalog GET forwards; POST reservations cross-origin → 403)
- [ ] **Step 2:** Run `node --test provider-sites/tests/api-functions.test.mjs`. Expected: FAIL.
- [ ] **Step 3:** Implement both handlers in `shared/api/`, then run `sync-shared.mjs`.
- [ ] **Step 4:** Run the tests and the drift test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sites): same-origin free-AI and admin functions`.

### Task 6: Runtime patch, keyless own router and NVIDIA preset; manifest and network model

**Files:**
- Create: `provider-sites/shared/patch-foundation.mjs`, `provider-sites/tests/patch-foundation.test.mjs`
- Modify: both `public/agent-manifest.json` (`llm_router.base_url` = `https://<site>/api/llm/v1`, `mock:false`, `byok_router` unchanged), both `.hocon` (`llm_config.model_name` = the free model), both `package.json` build chain (append `node patch-foundation.mjs` before `test-flow.mjs`), `shared/public/ux.js` (adds the "Free demo AI · limited" note to the chat panel and a line in Settings: "Messages and the page data the assistant reads are sent to NVIDIA, or to the provider you choose.")

**Interfaces:**
- Produces: after the build, `public/runtime/llm.js` contains `function isOwnFreeRouter(url)`. It returns true only when `typeof location !== "undefined"`, `new URL(url, location.href).origin === location.origin` and the path starts with `/api/llm/`. The key-required refusal is skipped only in that case. `public/runtime/ui.js` `API_KEY_PROVIDERS` contains `{name:"NVIDIA", keyUrl:"https://build.nvidia.com", router:"https://w3gent-nvidia-router.vercel.app/api", model:"nvidia/nemotron-3.5-super-vl-120b-a12b", keyPrefixes:["nvapi-"], accessNote:"Free tier"}`.

- [ ] **Step 1: Write the failing tests** (they run the patch on a fresh copy of the pinned `skills/agentify-website/runtime` in a temp dir):
  - `patch throws when the llm.js needle is missing`
  - `patched LlmClient with no key calls https://voltparts-agentic.vercel.app/api/llm/v1/chat/completions when location.origin matches` (stub `location`, `fetch`)
  - `patched LlmClient with no key still refuses https://api.otari.ai/api/v1`
  - `patched LlmClient with no key refuses a same-origin path outside /api/llm/`
  - `providerForApiKey("nvapi-x") returns the NVIDIA entry`
  - `selectTopRouter(manifest, "", "") → base_url (free); with key "nvapi-…" and router override = relay → relay; with key and no override → byok_router` (Review Focus 2)
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement `patch-foundation.mjs` (string-replace with needles, `throw Error('Foundation hook missing: …')`, then `node --check` both files, the same style as `patch-followup.mjs`). Update the manifests, HOCON and ux.js, then sync.
- [ ] **Step 4:** Run the tests, then `npm run build` in both sites. Expected: PASS; `build_network.mjs --check` `OK`.
- [ ] **Step 5: Commit** `feat(sites): free default router and NVIDIA provider preset`.

### Task 7: Admin pages

**Files:**
- Create: `provider-sites/voltparts/public/admin.html`, `voltparts/public/admin.js`, `mendwell/public/admin.html`, `mendwell/public/admin.js`, `provider-sites/shared/public/admin-core.js` (login form, session, `api(path, {method, body})`, error banner), `provider-sites/tests/admin-ui.test.mjs`

**Interfaces:**
- Consumes: the `/api/admin/*` contract from Task 5.
- Produces:
  - Pages use the site's `styles.css` and `<meta name="robots" content="noindex">`, and are not linked from `index.html`.
  - VoltParts: a table of SKU / name / stock input (0–99) / revision / **Save**, and lists of the last 50 stock events and the last 50 reservations.
  - Mendwell: a date picker over the 10 dates, a 4-slot grid with **Block** / **Unblock** (booked slots show "Booked" with no button), and the list of upcoming appointments.
  - Every refusal shows the Worker's `reason` next to the row.

- [ ] **Step 1: Write the failing tests** (DOM stand-in from the skill's `templates/tests/stub_document.mjs`):
  - `VoltParts save sends {sku, stock, expectedRevision} from the row and re-renders the new revision`
  - `a 409 shows the reason and keeps the typed value`
  - `Mendwell shows Booked with no button for a booked slot`
  - `logout calls DELETE session and shows the login form`
  - `no admin link in index.html`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the pages.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sites): owner admin pages`.

### Task 8: Shared bookings (bridge write windows) and network instructions

**Files:**
- Create: `voltparts/public/bridge/callers.js`, `voltparts/public/bridge/reserve-part-window.js`, `mendwell/public/bridge/callers.js`, `mendwell/public/bridge/book-appointment-window.js`, `provider-sites/tests/bridge-writes.test.mjs`
- Modify: both `public/bridge/bridge-actions.js` (register the write), both `.hocon` (instructions)

**Interfaces:**
- Produces:
  - `callers.js` exports `PARTNER_WRITE_ORIGINS` (VoltParts: `["https://mendwell-agentic.vercel.app"]`; Mendwell: `["https://voltparts-agentic.vercel.app"]`). W3GENT is added here later.
  - Each window module follows the skill's `templates/bridge/write-window.js` (`definition()`, `start(args, context)`, form, `cancel`, `result`), with:
    - VoltParts `reserve_part`: input `{sku (enum from the catalog), quantity 1–3}`; `start` fetches `/api/quote` and returns its refusal before any form; submit `POST /api/reservations {contactName, contactEmail, sku, quantity, expectedRevision, idempotencyKey: crypto.randomUUID()}`; confirm label **Reserve part**; summary lines Part / SKU / Quantity / Total `₹…` / `No payment is collected.`
    - Mendwell `book_appointment`: input `{serviceId (enum), device, date, time}`; `start` checks `/api/slots` and `/api/estimate`; confirm label **Book appointment**; summary Service / Device / Date / Time IST / Labor `₹…` / `Parts are not included.`
    - `result()` returns `{ok:true, reference, summary, status}` only: no name, email or proof. The confirmation in the window shows the reference and a verify link (`/api/reservations/verify?reference=…&proof=…` or the appointments one) for the visitor only.
    - A non-OK or thrown submit → the window shows the reason; a network failure after sending → `{ok:false, outcome:"unknown", reason:"We could not confirm the result. Do not retry; check the receipt link or ask the site."}`.
  - HOCON:
    - VoltParts instructions: remove "VoltParts cannot create a Mendwell appointment" and the "do NOT claim booking can be completed by VoltParts" sentences. Add: "Mendwell can book a repair in its own window after the visitor agrees; ask repair_service to book only when the visitor asks, never send names or emails, and report only the reference Mendwell returns."
    - Mendwell mirrors this for parts reservations.

- [ ] **Step 1: Write the failing tests:**
  - `bridge registers reserve_part as irreversible, availability bridge, confirmsInWindow, callerOrigins = PARTNER_WRITE_ORIGINS and not "*"` (same for Mendwell)
  - `reads keep callerOrigins ["*"]`
  - `quote refusal returns the reason and renders no form`
  - `Cancel resolves ok:false and posts nothing`
  - `submit posts once with the quote revision; double submit posts once`
  - `result has no contactName, contactEmail or proof` (scan every string value)
  - `agentTools in the manifest still match registered names`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement and rebuild both sites (`build_network.mjs` must report the bridge write in its "Bridge:" line).
- [ ] **Step 4:** Run the tests + `npm run build`. Expected: PASS; `check_partner.mjs` against a local `serve_site.mjs` copy of each site prints the shared write.
- [ ] **Step 5: Commit** `feat(sites): shared bookings in provider windows`.

### Task 9: Headers and Content-Security-Policy

**Files:**
- Modify: both `vercel.json` `headers`
- Create: `provider-sites/tests/headers.test.mjs`

**Interfaces:**
- Produces:
  - **`/(.*)`:** `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' https://api.otari.ai https://eu.api.otari.ai https://openrouter.ai https://api.openai.com https://api.anthropic.com https://api.groq.com https://generativelanguage.googleapis.com https://w3gent-nvidia-router.vercel.app <partner origin>; frame-src 'self' <partner origin>; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'` (add any other origin the runtime's `API_KEY_PROVIDERS` or OpenRouter connect needs, after the browser check in Step 4)
  - **`/bridge/(.*)`:** the same, but `frame-ancestors *`
  - **`/admin(.*)`:** `frame-ancestors 'none'` + `X-Robots-Tag: noindex`
  - The existing CORS headers on the public agent files stay.

- [ ] **Step 1: Write the failing test:**
  - each `vercel.json` has the three CSP rules
  - `connect-src` includes every `router` origin in the built `runtime/ui.js` `API_KEY_PROVIDERS` and the partner origin
  - `/bridge` allows any ancestor; `/admin` none
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS. The browser check of the CSP happens in Task 12 on the preview.
- [ ] **Step 5: Commit** `feat(sites): restrictive CSP`.

### Task 10: Conformance and MVP negative checks

**Files:**
- Create: `provider-sites/tests/conformance.test.mjs` (uses the built `public/runtime/` and the skill's `templates/tests/scripted_model.mjs` harness)

**Interfaces:**
- Consumes: built sites from Tasks 6–8.

- [ ] **Step 1: Write the tests**, for each site:
  - `build_network --check passes`
  - `front agent reads through a website_* tool with a scripted model and gets status succeeded`
  - `irreversible reserve_part/book_appointment is not offered without a confirmation callback`
  - MVP §6:
    - `a network with a missing agent reference is rejected before any model call`
    - `a composition cycle A→B→A is stopped with a visible Skipped/error message`
    - `an over-budget turn (more than 24 agent calls) stops with an error`
    - `a peer origin not in allowed_peers is refused with an error and no fetch`
    - `declined consent fetches nothing from the peer`
    - `with a BYOK key active, no request to the peer origin carries Authorization` (record every stubbed fetch)
    - `sly_data is absent at the peer`
- [ ] **Step 2:** Run after `npm run build`. Expected: PASS. A failure here is a real gap: fix it in the owning task's files, never in the runtime.
- [ ] **Step 3: Commit** `test(sites): conformance and MVP negative checks`.

### Task 11: Relay models endpoint

**Files:**
- Create: `nvidia-relay/api/models.js`
- Modify: `nvidia-relay/tests/relay.test.js`, `nvidia-relay/README.md`

**Interfaces:**
- Produces: `GET /api/models` with an allowed Origin → `{object:"list", data:[{id:"nvidia/nemotron-3.5-super-vl-120b-a12b", object:"model", owned_by:"nvidia"}]}` plus the same CORS headers; a foreign Origin → 403; `OPTIONS` → 204.

- [ ] **Step 1: Write the failing tests** for the three cases.
- [ ] **Step 2:** Run `node --test` in `nvidia-relay/`. Expected: the 3 new tests FAIL, the 9 old ones PASS.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: 12 PASS.
- [ ] **Step 5: Commit** `feat(relay): models endpoint for the runtime's model check`.

### Task 12: Live smoke script

**Files:**
- Create: `provider-sites/scripts/smoke-live.mjs`

**Interfaces:**
- Produces: `node scripts/smoke-live.mjs <voltparts origin> <mendwell origin>` prints one `PASS`/`FAIL` line per check and exits non-zero on any `FAIL`. Checks:
  - `agent-manifest.json`, `<network>.network.json`, `links.json` and `bridge/agent-manifest.json` return 200 with `Access-Control-Allow-Origin: *`
  - `check_partner.mjs` passes both ways, and VoltParts lists the shared write
  - `/api/public/availability.json` has keys `ok,currency,demo,revision,updatedAt,items`
  - `/api/admin/inventory` without a cookie → 401
  - `POST /api/llm/v1/chat/completions` with `Origin: https://example.com` → 403
  - `/api/llm/v1/models` → exactly the free model
  - the CSP header is present on `/`, `/bridge/action-bridge.html` and `/admin`
  - no response contains a `BACKEND`, `nvapi-` or `otk_` string

- [ ] **Step 1:** Write the script.
- [ ] **Step 2:** Run it against production now. Expected: FAIL only on the not-yet-deployed checks (llm, admin, CSP, shared write). Record this as the baseline.
- [ ] **Step 3: Commit** `test: live smoke script`.

### Task 13: Rollout (owner steps marked **OWNER**)

**Files:**
- Create: `provider-sites/scripts/rotate-backend-key.mjs`, `provider-sites/README.md` (replace), `provider-sites/RELEASE.md` (evidence log)

**Interfaces:**
- Produces: `node scripts/rotate-backend-key.mjs voltparts|mendwell` generates 32 random bytes as hex, pipes them into `npx wrangler secret put BACKEND_KEY --env <site>` and into `npx vercel env add BACKEND_AUTH production|preview|development` (after `vercel env rm … --yes`), and prints only `done`.

- [ ] **Step 1: OWNER** runs `npx wrangler login`, then:
  - `npx wrangler secret put NVIDIA_API_KEY --env voltparts` and `--env mendwell`
  - `npx wrangler secret put ADMIN_PASSWORD --env voltparts` and `--env mendwell`

  Then the builder runs `ADMIN_SESSION_KEY` through the same pipe as the rotate script (a new random value per env).
- [ ] **Step 2:** `npx wrangler d1 migrations apply w3gent_voltparts --remote --env voltparts` (and mendwell), with `0001_baseline` already marked as applied. Check: `SELECT name FROM sqlite_master` shows `rate_limits` (+ `blocked_slots` on Mendwell), and row counts of `reservations`/`appointments` are unchanged.
- [ ] **Step 3:** `npx wrangler deploy --env voltparts` and `--env mendwell` (`keep_vars = true`, so the legacy plain `BACKEND_SECRET` still works). Check: the live sites still answer `/api/catalog` and `/api/services`, and `smoke-live` shows no new failures.
- [ ] **Step 4:** Run `rotate-backend-key.mjs` for both sites.
- [ ] **Step 5:** `npx vercel deploy` in both sites (preview). Run `smoke-live.mjs <preview urls>`. Expected: all PASS except checks tied to production origins (partner `callerOrigins`, which are expected to fail on preview).
- [ ] **Step 6: Browser check on the previews:**
  - free chat answers with a real `website_*` tool call (the Agent activity tab shows the model call to `/api/llm/v1`)
  - NVIDIA preset with the owner's key works through the relay
  - admin login → stock change appears in `availability.json` → reset to its old value
  - the CSP causes no console errors on `/`, in the chat or in settings
  - Record the free-model tool-calling result in `RELEASE.md`. **If the model fails tool calls, stop and ask the owner.**
- [ ] **Step 7:** Promote both previews (`npx vercel promote <url>`), then run `smoke-live.mjs` on production. Expected: all PASS.
- [ ] **Step 8: Browser check on production:**
  - VoltParts chat → "Book a battery replacement at Mendwell for tomorrow 11:00" → consent card → Mendwell window → confirm → the chat shows the reference → `/api/appointments/verify` confirms it
  - decline on the card fetches nothing
  - Cancel in the window creates nothing
  - then unblock/clean up with admin only where the test created state (block the test slot if needed; never delete records)
- [ ] **Step 9:** Remove the legacy plain `BACKEND_SECRET` (set `keep_vars = false`, deploy both envs). Check `smoke-live` PASS and that the Worker settings show no `plain_text` `BACKEND_SECRET`. Delete the legacy branch of `backendAuthorized` and redeploy.
- [ ] **Step 10:** Write `README.md`:
  - setup and test commands
  - the OWNER secret commands
  - limits and the off-switch (`FREE_LLM_ENABLED=false` or `npx wrangler secret delete NVIDIA_API_KEY --env …`)
  - rollback (`npx vercel rollback dpl_7pwwRZiJ8GeKo8E2uoJ86gq2cgLx` / `dpl_3vNWkn64rdsReGiVnwZg5n6MLeVK`, `npx wrangler rollback --env …`)

  Fill `RELEASE.md` with the deployment IDs and the check results.
- [ ] **Step 11: Commit** `chore: release provider foundation; README and evidence`.
