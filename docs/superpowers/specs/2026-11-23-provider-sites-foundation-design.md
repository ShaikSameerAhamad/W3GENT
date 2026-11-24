# Provider sites foundation (VoltParts + Mendwell): design

**Date:** 23 Nov 2026 · **Status:** approved by the owner on 23 Nov with changes (limits, admin and Mendwell scope as proposed; model `nvidia/nemotron-3.5-super-vl-120b-a12b`; same repo; the existing NVIDIA relay used for BYOK; no docs ADR) · **Scope:** `provider-sites/` and `nvidia-relay/`. W3GENT itself comes later.

## 1. Intent

VoltParts (parts supplier) and Mendwell (repair service) are the two independent agentic websites that W3GENT will connect to, verify, reuse and watch. They need to be strong foundations: conforming to MVP spec 0.3 (same rules as 0.2), working for any visitor without a paid key, safe, reproducible from source, and ready for the W3GENT story, where an owner changes stock, a watch sees it, and the visitor approves a booking on the provider's own site, which returns a real receipt.

Both are live now (`voltparts-agentic.vercel.app`, `mendwell-agentic.vercel.app`) and pass Cognizant's `check_partner` in both directions. This work fixes the gaps found on 23 Nov and adds what W3GENT needs, **without breaking what works and without touching existing records**.

## 2. Goals

1. **Reproducible builds.** Source in git (`provider-sites/` in the W3GENT repo). The full build chain lives in the repo, so a redeploy can't silently drop the UX patches (today the project setting says `node build.mjs`, but the live builds used `npm run build && node patch-runtime.mjs && node patch-followup.mjs && node test-flow.mjs`).
2. **Free default AI.** Any visitor can chat without a key. The site's own default router is backed by the owner's NVIDIA key, which stays server-side and is rate-limited. This covers MVP interoperability check 2.
3. **NVIDIA as a bring-your-own-key option** in AI model settings, next to the providers already offered.
4. **Shared bookings on the provider's own site.** VoltParts shares `reserve_part` and Mendwell shares `book_appointment` with allowed partner sites. Each opens in the provider's own window, where the visitor types their details and confirms. The chat gets back a reference, never personal details.
5. **Owner admin.** Password-protected `/admin`. On VoltParts: change stock per SKU, with every change logged (this is the public condition W3GENT will watch). On Mendwell: list upcoming appointments and block or unblock slots.
6. **Secrets.** A separate encrypted `BACKEND_SECRET` per site, with new values, replacing today's shared plain-text binding.
7. **Hardening.** A restrictive Content-Security-Policy, and an origin check on every write.
8. **Evidence.** Node tests (business rules, Worker, network/manifest, the spec's negative cases), a live smoke script, and recorded browser checks.

## 3. Non-goals

W3GENT itself; payments; email or SMS; cancelling or rescheduling appointments; restock alerts on the provider sites; redesigning the look or copy beyond what new features need; moving off Vercel/Cloudflare; any automatic "agentify any website" feature.

## 4. Anti-goals (failure even if it "works")

- Any success shown without a provider-issued, stored record. Any unknown outcome reported as success.
- The NVIDIA key, the admin password or `BACKEND_SECRET` reaching a browser, the repo, a log or a manifest.
- Deleting or rewriting existing parts, reservations or appointments in production D1.
- A regression in today's live behavior: manual flows, the chat, VoltParts ⇄ Mendwell consent, and the reads partners use.
- Editing the vendor runtime other than through the named, checked build-time patches.

## 5. Constraints

- Upstream runtime pinned at `e34299792cb85f6eb27fed896fdedf65880b458b` (still current as of 23 Nov; later upstream commits only add directory entries).
- The runtime refuses any non-mock router call without a key (`runtime/llm.js`, `chat()`), so keyless default inference needs a build-time patch.
- NVIDIA's API (`https://integrate.api.nvidia.com/v1`, OpenAI-compatible) doesn't allow browser CORS, so both the free path and NVIDIA BYOK go through a same-origin server endpoint.
- Peer calls run on the **caller's** router (spec §4). The free endpoint only serves each site's own visitors, never W3GENT's.
- Production D1 changes are additive only (new tables and columns).

## 6. Approaches considered (free AI endpoint)

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | `/llm` route on each existing Cloudflare Worker, NVIDIA key as a Worker secret, reached through the Vercel `/api` function as today. Rate-limit counts in the existing D1. | Reuses the infrastructure already there, with no new service. Off-switch: delete one secret. |
| 2 | A Vercel function holding the key, plus Vercel KV or Upstash for counts | Adds a service and cost. |
| 3 | No runtime patch: hand the browser a short-lived session token as its "key" | Fragile: the settings panel would show the token as the visitor's key and save it in their profiles. |

The owner chose 1 (23 Nov). The owner also approved the shared-booking and admin proposals.

## 7. Design

### 7.1 Repository and build

```
provider-sites/
├─ voltparts/   Vercel project root (prj_FtfQ…)  public/, api/, build.mjs, patch-*.mjs, tests/
├─ mendwell/    Vercel project root (prj_oIbh…)
├─ backend-worker/  index.js (shared, MODE a|b), wrangler.toml (env voltparts, env mendwell), migrations/, tests/
├─ shared/      code both sites use (copied into each site at build time, so each Vercel project stays self-contained)
└─ scripts/     smoke-live.mjs, check-both.mjs
nvidia-relay/   the owner's NVIDIA BYOK CORS relay (Vercel prj_mfFC…), shared later with W3GENT
```

- `vercel.json` sets `buildCommand` to the full chain, and `package.json` `build` runs the same chain, so the dashboard setting no longer matters. The build fails if any patch hook is missing (today's behavior).
- Each Vercel project is linked with `vercel link` (`.vercel/` is gitignored). Deploys come from the CLI. No Git integration (the projects have none today).
- Worker deploys use `wrangler deploy --env voltparts|mendwell` from `backend-worker/`. The owner runs `npx wrangler login` once.
- D1 migrations: `0001_baseline.sql` (today's schema, marked applied) and later additive files.

### 7.2 Free default AI (NVIDIA, owner-funded)

**Request path:** browser → `POST https://<site>/api/llm/v1/chat/completions` (same origin, no key) → Vercel function `api/llm.js` → Worker `/llm/v1/chat/completions` with `x-demo-auth` → NVIDIA with `Authorization: Bearer $NVIDIA_API_KEY`. The response is streamed back unchanged (SSE). `GET …/v1/models` returns only the allowed models.

**Vercel routing:** explicit rewrites for `/api/llm/:path*` → `api/llm.js` and `/api/nvidia/:path*` → `api/nvidia.js`, placed **before** today's catch-all `/api/:route*` rewrite. Both functions set `maxDuration` 60 s in `vercel.json` and stream the body without buffering. Streaming through the Worker uses I/O wait, not CPU time, but this must be confirmed on the account's Workers plan during the first preview test.

**Checks in the Vercel function:** `Origin` must equal the site's own origin; JSON only; body ≤ 256 KB. It forwards the client IP in `x-client-ip` (trusted by the Worker only together with the backend secret).

**Limits in the Worker** (proposed defaults, set in `wrangler.toml` vars, adjustable):

- model must be on `FREE_MODELS`; otherwise 400 with a clear message
- `max_tokens` capped at 1024 (set when missing); `n` forced to 1
- per IP (salted hash, never the raw IP): 40 model calls per 10 min and 300 per day
- per site: 3,000 model calls per day
- over a limit → 429: "The free demo AI is busy or at its limit. Try again later, or add your own key in AI model settings."
- `FREE_LLM_ENABLED="false"` or a missing `NVIDIA_API_KEY` → 503, "free AI is off". **This is the off-switch after the hackathon.**
- Counts live in a new D1 table `llm_usage(bucket TEXT, key TEXT, count INTEGER, PRIMARY KEY(bucket,key))`; old buckets are purged during requests.
- No prompt or response content is stored or logged.

**Runtime patch (build step, checked):** in `runtime/llm.js`, skip the "key required" refusal only when `new URL(baseUrl).origin === location.origin` and the path starts with `/api/llm/`. Any other keyless router still fails as before.

**Manifest:** `llm_router.base_url = "https://<site>/api/llm/v1"`, `mock: false`. `byok_router` stays as it is today. The HOCON `llm_config.model_name` = the chosen NVIDIA model.

**Model (owner's choice):** `nvidia/nemotron-3.5-super-vl-120b-a12b`, the only entry in `FREE_MODELS`. Once the key is in, run a scripted tool-calling smoke test (a read tool, a delegation, a `render_cruse` call, streaming) and record it in `provider-sites/README.md`. If the model fails tool calls, stop and ask the owner before choosing another.

**UI:** the chat shows "Free demo AI · limited" while no key is set. Settings still work for BYOK. Page and settings text say that messages and the page data the assistant reads go to NVIDIA (or to the visitor's chosen provider).

### 7.3 NVIDIA as BYOK: the owner's existing relay

- **Use the owner's relay, already deployed:** `w3gent-nvidia-router` (Vercel `prj_mfFCMeWsWjyx4cRXGjI8MukerGqz`, production `dpl_GsLw3SnqKj8Ehikie7pZVo5FU957`, `https://w3gent-nvidia-router.vercel.app/api`). Checked on 23 Nov:
  - the deployed files are byte-identical to `W3GENT_NVIDIA_CORS_Relay_Source.zip`
  - its tests pass and `/api/health` is live
  - it forwards **the visitor's own** `Authorization` header to a fixed NVIDIA URL and stores nothing
  - it answers only Origins `voltparts-agentic` and `mendwell-agentic`
- Its source moves into the repo at `nvidia-relay/` (top level, because W3GENT will use it too). Small changes:
  - add `GET /api/models` so the runtime's model check works
  - add W3GENT's origin when it exists
  - keep the "no key logging" tests
- A build patch adds an NVIDIA entry to the runtime's `API_KEY_PROVIDERS`:
  - router `https://w3gent-nvidia-router.vercel.app/api`
  - key prefix `nvapi-`, key URL `https://build.nvidia.com`
  - model `nvidia/nemotron-3.5-super-vl-120b-a12b`, note "Free tier"
  - visitors then pick NVIDIA and paste a key, with no Advanced settings
- The relay origin is added to `connect-src` (§7.7).
- The relay is **BYOK only**. It never holds the owner's key. Owner-funded free chat for visitors without a key is §7.2.

### 7.4 Shared bookings (bridge write windows)

Following the skill's "Share writes" (`references/linking.md`):

- **VoltParts:** `bridge/reserve-part-window.js` registers `reserve_part` with `effect: "irreversible"`, `availability: "bridge"`, `confirmsInWindow: true`, `callerOrigins` = the `PARTNER_WRITE_ORIGINS` list in `bridge/callers.js` (initially `https://mendwell-agentic.vercel.app`; W3GENT's origin is added later in one line).
  - Input: `sku`, `quantity` only; the description says never to ask for personal details.
  - `execute` first checks `/api/quote` and returns the site's reason when it refuses. Otherwise it shows a form in VoltParts' window (site stylesheet): part, quantity, total in ₹, "No payment is collected", name and email, buttons **Reserve part** and **Cancel**.
  - The form posts to `/api/reservations` on VoltParts' own origin, with the quote revision and a fresh idempotency key.
  - It returns `{ok, reference, sku, quantity, total, status}`. The window shows the visitor their receipt, including a verification link. Cancel → `{ok:false, reason:"Visitor cancelled"}`. Timeout or network loss → unknown outcome; no retry.
- **Mendwell:** the same pattern for `book_appointment` (`serviceId`, `device`, `date`, `time`). Partner writes are allowed for `https://voltparts-agentic.vercel.app` (plus W3GENT later).
- **Network instructions:** VoltParts no longer says "VoltParts cannot create a Mendwell appointment". It may ask Mendwell to book only after the visitor agrees, and it says the visitor confirms in Mendwell's window. Mendwell likewise for parts. The `flow.js` link hand-off stays as a fallback.
- The page's own local `reserve_part` / `book_appointment` (with the W3AgentUX dialog) are unchanged.

### 7.5 Owner admin

- **Pages:** `/admin` (`admin.html` + `admin.js`, `noindex`, not linked from the public nav). Login takes a password, which goes to `POST /api/admin/session` → Worker `/admin/login`.
  - The Worker compares in constant time with `ADMIN_PASSWORD` (a Worker secret the owner sets) and returns an HMAC-signed token valid for 2 h.
  - Vercel sets it as an `HttpOnly; Secure; SameSite=Strict` cookie.
  - Logins are limited to 5 per 15 min per IP (D1). Logout clears the cookie.
- Every admin API call needs the cookie **and** a same-origin `Origin`. The Vercel function passes the token on to the Worker, which verifies it.
- **VoltParts admin:**
  - a table of SKUs with name, current stock and revision, and a stock input (integer 0–99) with **Save** per row
  - Save → Worker sets `stock`, `revision+1`, `updated_at`, `meta.inventory_revision+1`, and inserts `stock_events(sku, previous_stock, next_stock, changed_at, source='admin')`, all in one D1 batch, guarded by the revision the page loaded (a stale save is refused)
  - below the table: the last 50 stock events and the last 50 reservations (reference, SKU, quantity, time; email masked as `a***@domain`)
- **Mendwell admin:**
  - upcoming appointments for the next 10 days (reference, service, device, slot)
  - a slot grid per date with Block / Unblock (new table `blocked_slots(slot_at TEXT PRIMARY KEY, created_at TEXT)`)
  - `/api/slots` and `POST /api/appointments` treat blocked slots as unavailable; a booked slot can't be blocked
- **Migrations (additive):** `ALTER TABLE stock_events ADD COLUMN source TEXT DEFAULT 'reservation'`, `blocked_slots`, `llm_usage`, `admin_logins`.
- `/api/public/availability.json` stays exactly as it is. It is W3GENT's watch source.

### 7.6 Secrets and keys

| Secret | Where | Who sets it |
|---|---|---|
| `BACKEND_SECRET` (separate per site, new value) | Worker secret + Vercel `BACKEND_AUTH` (encrypted) | generated by a script and piped straight into `wrangler secret put` / `vercel env add`; never printed |
| `NVIDIA_API_KEY` | Worker secret (both envs) | **owner**: `npx wrangler secret put NVIDIA_API_KEY --env voltparts` (and `--env mendwell`) |
| `ADMIN_PASSWORD`, `ADMIN_SESSION_KEY` | Worker secret per env | **owner** sets the password; the session key is generated by the script |

Zero-downtime switch: the Worker temporarily accepts `BACKEND_SECRET` **or** `BACKEND_SECRET_PREVIOUS`. Then deploy, update Vercel, redeploy, verify, delete the previous one and the old plain-text binding.

### 7.7 Hardening

- **CSP:**
  - main pages: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'` + the BYOK provider origins the runtime offers + partner origins; `frame-src 'self'` + partner origins; `worker-src 'self' blob:`; `object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'`
  - `/bridge/*`: `frame-ancestors *`, because callers embed it hidden and reads are public
  - `/admin`: `frame-ancestors 'none'`
  - all of it checked in a real browser before release
- Writes (`/api/reservations`, `/api/appointments`, admin) keep the same-origin check. The Worker rejects anything without the backend secret, as today.

### 7.8 Tests and evidence

- **Worker:** `node --test` with a small D1 stand-in on `node:sqlite`. Covers:
  - reservations: success, a repeated request returns the same result, a stale revision is refused, out of stock, quantity limits
  - appointments: success, a taken slot is refused, blocked slots, dates out of range
  - admin: no cookie, a bad token, an expired token, a stale save, login limit
  - LLM proxy: wrong model, `max_tokens` capped, per-IP / daily / site limits, off-switch, key never echoed (upstream mocked)
- **Site:** the skill's checks adapted to these sites:
  - `build_network.mjs --check`
  - manifest ⇄ registered actions; bridge actions and `callerOrigins` (writes never `"*"`)
  - read actions through the runtime with a scripted model; an irreversible action hidden without a confirmation callback
  - each bridge write window: cancel changes nothing, a refusal opens no form, success returns a reference without personal details
  - `test-flow.mjs` kept
- **MVP check 7:** an invalid network, a composition cycle, an over-budget request and a denied origin each produce a visible error (scripted model in Node; also a browser check).
- **`scripts/smoke-live.mjs <origin>`:**
  - public files return 200 with CORS
  - `check_partner` passes both ways
  - availability JSON is well formed
  - `/api/admin/*` without a cookie → 401
  - `/api/llm` from a foreign Origin → 403
  - `/api/llm/v1/models` lists only the allowed models
- **Browser checks:**
  - on both preview and production: free chat on each site answers using a real tool call
  - VoltParts → Mendwell consent card → booking window → real Mendwell receipt (checked through `/api/appointments/verify`)
  - declining and cancelling leave nothing behind
  - an admin stock change shows up in `availability.json`
  - the CSP causes no console errors

### 7.9 Rollout and rollback

1. Build and test locally (both sites served on `127.0.0.1` / `localhost`, Worker with `wrangler dev`).
2. Apply the D1 migrations (additive) and deploy the Worker accepting both old and new secrets. Set the new secrets.
3. Update Vercel env, deploy **previews**, and run the smoke script and browser checks on the preview URLs.
4. Promote to production, run the smoke script and browser checks again, then remove the old secret and plain-text binding.
5. **Rollback:** Vercel instant rollback to `dpl_7pwwRZiJ8GeKo8E2uoJ86gq2cgLx` / `dpl_3vNWkn64rdsReGiVnwZg5n6MLeVK`; Cloudflare Worker rollback to the current version. Migrations are additive, so the old code keeps working against the new schema.

### 7.10 Docs

- `provider-sites/README.md`: setup, the owner commands for the secrets, limits, the off-switch, and test commands. `nvidia-relay/README.md` is kept.
- Changes to the W3GENT planning docs (the workshop → parts example) are out of scope here (owner, 23 Nov).

## 8. Left to the builder

- Exact NVIDIA model (chosen by the test in §7.2).
- File and function names inside the patterns above, how the admin UI is laid out within the existing design system, and the exact CSP origin list (checked in the browser).
- How `shared/` code is copied into each site at build time.

## 9. Owner actions needed during the build

1. `npx wrangler login` (once).
2. Add `NVIDIA_API_KEY` and `ADMIN_PASSWORD` with the commands in §7.6.
3. Tell us W3GENT's production origin when it exists; it gets added to the two `callers.js` lists.
