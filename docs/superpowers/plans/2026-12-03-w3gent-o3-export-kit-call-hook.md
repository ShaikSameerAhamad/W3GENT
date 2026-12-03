# O3: Export Kit and Call Hook Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An owner downloads a kit built from their site's shared actions, and a call hook that shows every calling site in Callers.

**Architecture:** The kit is generated in the browser by pure modules in `web/src/lib/app/kit/` and zipped there. The Worker only holds the report key and kit record, validates `w3gent.json`, checks a feed, and takes batched hook reports into the existing `call_totals` table (channel `hook`).

**Tech Stack:** Cloudflare Worker + D1, Next.js 15, `node --test`, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-01-w3gent-owner-workspace-design.md` §7.3, §7.4, §10, §13, §16.

## Global Constraints

- Kit version string `w3gent-kit-v1`. Every generated text file's header names W3GENT, the kit version, the date and the network file's SHA-256.
- Report key: `w3rk_` + 32 random bytes base64url.
- Hook report: `{ key, calls: [{ caller, action, effect, outcome: "ok"|"refused"|"error", ms_bucket, n }] }`, at most 50 entries. Never arguments or results. At most one report per 60 s, plus `pagehide`.
- `HOOK_BATCHES_DAY = 500` per site base per day (one `rate_limits` row, no per-IP row); `HOOK_ROWS_DAY = 20000` global (one row). Over a limit, dropped silently.
- The hook never delays or fails a bridge action.
- A report counts only when the request's `Origin` equals the key's base origin.
- Hook rows are kept 90 days. Caller groups under 3 calls fold into "Other sites"; totals always shown.
- Copy, verbatim: "Some calls weren't counted today" · "Your actions changed since you made the kit" · "Get the call hook" · "A starting point: fill in each tool's call to your API, then deploy." · "Only Chromium browsers have WebMCP today, behind a trial or a flag. Your site works as before everywhere else." · "No calls yet. Calls through W3GENT show here; add the call hook to see calls from every site."
- WebMCP template: `cognizant-ai-labs/agentic-web` PR #107, head `53a1df74c505` (open on 3 Dec), credited, Apache-2.0. It registers `site-actions.js` actions, never bridge actions.
- Anyone previews the kit for a site they added; the hook and key need a verified site.
- Provider sites: additive changes only.

## Decisions the spec leaves open

- The report key is stored as is (it is published in a public file), so the kit can be downloaded again without breaking an installed hook. "Replace key" makes a new one.
- `w3gent.json` carries no header: the community schema forbids extra fields. `references/actions.json` carries it as a `generated` field.
- The `<w3gent-watch>` snippet stays out until differentiator 5 (§7.4).
- Duration buckets: `<100`, `<500`, `<2000`, `<10000`, `10000+` (ms). Not stored.

## Review Focus

- A bridge action that throws, hangs or returns nothing: the hook rethrows or returns exactly what the action did.
- A provider CSP without `https://w3gent.vercel.app` in `connect-src`: actions still work; the kit's README says to add it.
- A forged or oversized report (wrong Origin, `n` = 1e9, 500 entries, junk caller, unknown action name): refused or clamped, never a 500, never over the row cap.
- A W3GENT call seen both ways on one day is counted once.
- A site with no shared actions, or action names/descriptions containing Markdown, quotes or backticks: the kit says so, and the files stay valid.

---

### Task 1: Worker report keys and kit record

**Files:** Create `worker/migrations/0014_kit_hook.sql`, `worker/src/kit.js`, `worker/tests/kit.test.mjs`. Modify `worker/src/index.js`, `worker/src/sites.js` (delete and forget remove the rows; fix the stale `files_check` comment).

**Interfaces — Produces:**
- Tables `hook_keys(workspace_id, site_id, base, report_key UNIQUE, created_at, first_report_at, last_report_at, PK(workspace_id, site_id))`, `kits(workspace_id, site_id, network_hash, made_at, PK(workspace_id, site_id))`, `hook_drops(base, day, PK(base, day))`.
- `GET /sites/:id/kit` → `{ok, madeAt|null, changed, verified, key|null, lastReportAt|null}`; `changed` = stored network hash ≠ the site's current one.
- `POST /sites/:id/kit {replaceKey?, downloaded?}` → same shape; records the kit, makes the key if verified and none exists; bumps `kit_generated` (or `kit_downloaded` when `downloaded`).

- [ ] Failing tests: unverified site gets `key: null` and a kit record; verified gets `/^w3rk_[A-Za-z0-9_-]{43}$/`; a second POST keeps it; `replaceKey` changes it; another workspace gets 404; changed network hash gives `changed: true`; deleting the site and forgetting the workspace remove both rows.
- [ ] Run `cd worker && npm test` (FAIL), implement `kitRoute(db, ws, request, path, now)`, run (PASS), commit.

### Task 2: Worker hook reports and Callers

**Files:** Create `worker/src/hook.js`, `worker/tests/hook.test.mjs`. Modify `worker/src/calls.js`, `index.js`, `ops-views.js`, `wrangler.toml` (the two vars).

**Interfaces — Consumes:** `hook_keys`, `hook_pauses`, `recordSiteEvent`, `hit`. **Produces:**
- `POST /public/calls` (body JSON sent as `text/plain`, header `origin`) → always `204` for a well-formed request, including drops; `400` for unparseable or over 16 KB; `403` for unknown key or wrong origin.
- Rows in `call_totals` with `channel='hook'`, `outcome` ok/refused/error, `caller` = the host of an https `caller` origin. `n` clamped to 1–100; entries with a bad caller or action name are skipped; more than 50 entries is `400`.
- Analytics: each caller row gets `source: "w3gent"|"hook"`; `calls.hook: {installed, lastReportAt, droppedToday}`. For `w3gent.vercel.app` on a day with hook rows, that day's count is the hook's, and `channels` still shows W3GENT's embed/link/alert split.

- [ ] Failing tests: accepted report appears in analytics with `source: "hook"`; wrong origin 403; replaced key 403; two workspaces' keys both count into one base; paused base records nothing; 501st batch and the row past `HOOK_ROWS_DAY` set `droppedToday`; `n: 1e9` counts 100; 51 entries 400; same-day W3GENT 3 + hook 5 shows 5; `new_caller` event once at the third call; `hook_first_report` bumped once; `dropOldCalls` removes hook rows older than 90 days; ops Abuse lists bases with drops.
- [ ] Fold in the O2 minor: no `new_caller` event for `w3gent.vercel.app`; "1 site" singular. One failing test each.
- [ ] Run (FAIL), implement `hookReportRoute(db, request, env, now)`, run (PASS), commit.

### Task 3: Worker feed check and declaration validation

**Files:** Modify `worker/src/kit.js`, `kit.test.mjs`; reuse `safeFetchText`, `declaration.js`, the feed reader in `watch-core.js`.

**Interfaces — Produces:**
- `POST /sites/:id/kit/feed {url}` → `{ok:true, items: <count>, keys: string[], numericFields: string[]}` or `{ok:false, reason: "off_origin"|"not_a_feed"|<safe-fetch reason>}`; 256 KB cap; 20 a day per workspace.
- `POST /sites/:id/kit/validate {declaration}` → `{ok}` or `{ok:false, reason}` using the same parser share creation uses.

- [ ] Failing tests: off-origin URL refused without a fetch; fixture VoltParts feed returns key `sku` and fields `stock, price, revision`; HTML answer is `not_a_feed`; `reuse: "write"` on a read is refused; 21st check 429.
- [ ] Implement, pass, commit.

### Task 4: The call hook file

**Files:** Create `web/src/lib/app/kit/hook.js` (+ `.d.ts`), `web/tests/kit-hook.test.mjs`.

**Interfaces — Produces:** `hookSource({ key, header }) -> string`, an ES module exporting `wrapActions(registry) -> registry` whose `register(def)` wraps `def.execute(args, context)`. Posts to `https://w3gent.vercel.app/api/public/calls` with `navigator.sendBeacon`, else `fetch(..., {method:"POST", mode:"no-cors", keepalive:true})`, body type `text/plain`. Outcome: thrown → `error`; `result.ok === false` → `refused`; else `ok`.

- [ ] Failing tests (import the generated source as a data URL with stubbed `navigator`, timers and `addEventListener`): result and thrown error pass through unchanged; a never-resolving execute is never awaited by the hook; the report has no argument or result values; 3 calls batch to one entry `n:3`; nothing is sent twice within 60 s; `pagehide` flushes; a throwing `sendBeacon` is swallowed; calls without `callerOrigin` are skipped.
- [ ] Implement, pass, commit.

### Task 5: Kit generators and zip

**Files:** Create `web/src/lib/app/kit/{index,skill,webmcp,mcp,declaration,zip}.js` (+ `index.d.ts`), `webmcp-template.js` (vendored, credited; update `NOTICE`), `web/tests/kit.test.mjs`.

**Interfaces — Consumes:** `hookSource`, capability records as `toCapability` returns them, the site snapshot. **Produces:** `buildKit({site, caps, key, date, declaration}) -> {files: [{path, text}]}` and `zipStored(files) -> Uint8Array`. Paths: `skill/SKILL.md`, `skill/references/actions.json`, `webmcp/webmcp.js`, `webmcp/README.md`, `mcp-server/{src/index.js,wrangler.toml,package.json,README.md}`, `w3gent.json`, and with a key `bridge/w3gent-calls.js`, `bridge/README.md`.

- [ ] Failing tests: SKILL.md frontmatter has `name` and `description` and the three rules; a pipe or backtick in a description doesn't break the table; `actions.json` schemas equal the input; the MCP Worker's generated module answers `initialize`, `tools/list` and `tools/call` when imported (reads hit a `// TODO: call your API` stub; writes return the site link and "Confirm this on <site>"); declaration defaults reads to `read`, writes to `none`, embed origins empty, and passes the Worker's parser; no key → no `bridge/`; the zip is read back by `worker/src/agent-pkg.js`'s reader; zero actions still builds with a "no shared actions" line.
- [ ] Implement, pass, commit.

### Task 6: Kit UI, Callers, Health, proxy

**Files:** Create `web/src/components/site/KitPanel.tsx`, `web/e2e/o3.spec.ts`. Modify `web/src/server/backend.js` (new routes; `public/calls` is `crossOrigin: true` and forwards `origin`), `app/app/s/[siteId]/actions/page.tsx` (section `#kit`; skeleton instead of "None yet" while loading), `CallersTable.tsx`, `lib/app/analytics.js`, the Health page, `app/app/docs/page.tsx`, `docs/TESTING_GUIDE.md`.

- [ ] Failing unit tests: a cross-origin POST is accepted only on `public/calls` and carries `origin`, never the workspace secret; tile and row source copy "Through W3GENT and your hook" / "hook".
- [ ] Failing e2e: preview each file with Copy; download the zip; unverified site shows no hook and says verify first; feed check offers fields; invalid declaration can't be copied; a report from the fixture shop's origin shows in Callers; empty Callers offers "Get the call hook"; kit at 375 px has no sideways scroll.
- [ ] Implement (O1 style: `ws-panel`, one file shown at a time, no filler), pass, commit.

### Task 7: Hooks on VoltParts and Mendwell

**Files:** `provider-sites/{voltparts,mendwell}/public/bridge/{w3gent-calls.js (new),bridge-actions.js}`, their `vercel.json` (`connect-src` for the bridge), `public/.well-known/w3gent-verify.txt`, `tests/`, `scripts/smoke-live.mjs`.

- [ ] Failing test per site: the built bridge imports `wrapActions` once, every registered action is wrapped, CSP allows W3GENT.
- [ ] Add the file (with a placeholder key until deploy) and the one line; pass; commit.

### Task 8: Review, deploy, evidence

- [ ] All suites, `tsc`, `eslint src e2e scripts`; fresh opus whole-branch review; fix with failing tests first.
- [ ] Deploy: migration 0014 (record bookmark), `w3gent-api`, `w3gent-ops`, web.
- [ ] Verify both sites in one workspace, make their keys, put them in the hook files, deploy both provider sites (preview, then promote), run both smokes.
- [ ] Production: one real bridge call from Mendwell shows in VoltParts' Callers as "hook"; download the VoltParts kit.
- [ ] `docs/evidence/plan-o3/`, ledger, tick O3 and correct O2's "PR awaiting" line in PRIORITIES, memory, PR for the owner's approval.
