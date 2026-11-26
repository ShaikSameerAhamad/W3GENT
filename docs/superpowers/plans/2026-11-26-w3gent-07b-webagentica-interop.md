# W3GENT Plan 7b: WebAgentica interop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** W3GENT becomes the independent discovery and evaluation layer for WebAgentica packages. WebAgentica (MIT Media Lab Project NANDA + USI, Apache-2.0) lists that layer as future work.
- **Verify packages:** anyone can paste a site address, and W3GENT finds the site's signed `agent.pkg` (`<link rel="agent-package">`) and verifies it to WebAgentica's published format 0.1. The result shows who signed it and what it asks for: permissions, tools, budgets and model needs.
- **Signed index:** W3GENT publishes its open index of verified packages as a WebAgentica signed agent index, so a WebAgentica browser can search it.
- **Audit trail:** W3GENT's own activity becomes a hash-linked audit trail, and a live test or Compare says "at most" what it will use before it runs.
- **Credits:** Docs credit WebAgentica plainly.
- W3GENT implements against the published format and copies none of WebAgentica's code. It never runs packages.

**Architecture:**
- **Reading a package (the Worker).** A pure module `agent-pkg.js` reads a ZIP_STORED archive, checks every rule the 0.1 spec states that matters for verification, re-hashes every member against `integrity.json`, and verifies the Ed25519 publisher signature over WebAgentica's transcript with WebCrypto. It then summarises the manifest, policy and tool contracts.
  - The Worker fetches the site's page and package with the existing `safeFetchText`/safe-fetch rules (WebAir sends no CORS, so a browser can't read them).
  - Results are stored per workspace in `package_checks`.
- **The signed index.** A Worker route builds an `org.webagents:agent-index-v0` content from public package checks (sites in W3GENT's public listing) and signs it with W3GENT's own Ed25519 key, wrapped in `org.webagents:signed-document-v0`. The key is a Worker secret, and the public key is published so people can pin it.
- **The audit trail.** Each activity row gains `prev_hash` and `hash`; inserts are chained with an optimistic check. A verify route recomputes the chain.

**Tech Stack:** As Plans 1–7. No new dependencies: WebCrypto SHA-256 and Ed25519 (supported in workerd and Node), plus a small RFC 8785 JCS for the JSON this plan touches (objects, arrays, strings, integers, booleans and null).

**Spec:**
- `docs/superpowers/specs/2026-11-23-w3gent-design.md` §7.13 (open and trusted; amended in Task 0 with a new §7.14);
- WebAgentica's published specs at `github.com/projnanda/webagentica`, read 26 Nov 2026: `spec/agent-pkg-v0.md` (§2 artifact, §3 manifest, §5 tools and permissions, §7 budgets, §8 integrity and signatures), `spec/extensions/signed-document-v0.md` and `spec/extensions/agent-index-v0.md`.

Requirements: §7.13's "open and trusted"; H-15/HA-14 (refusals with stable reasons); H-16 (correct attribution). Checklist: `docs/superpowers/plans/PRIORITIES.md`, "Later plans → Plan 7b", plus the minors folded in below.

## Global Constraints

- **Plans 1–7 still hold.** The branch is `feat/w3gent-webagentica`, cut from `main` at `dd031ce`. Commits are authored as `shaiksameer5861@gmail.com`.
- **Supported format, exactly:**
  - `agent.pkg` with `spec_version` `"0.1"`;
  - `integrity.json` `format` `"agent.pkg-integrity-v0.1"`;
  - `signatures/publisher.json` `format` `"agent.pkg-signature-v0.1"`, `algorithm` `"Ed25519"`.

  Anything else is refused with `package_version_unsupported`. W3GENT fails closed.
- **Archive rules** (from spec §2, the subset verification needs):
  - a single ZIP whose end-of-central-directory record is the last 22 bytes (no comment);
  - every entry stored (method 0), with no extra fields, no comments, no directory entries and no ZIP64;
  - local and central names match;
  - paths are ASCII, relative, ≤ 240 characters, components `[A-Za-z0-9_-][A-Za-z0-9_.-]*`, no `..`, no case collisions;
  - at most 256 payload members plus the two envelope files.

  **W3GENT's own limits:** archive ≤ 4 MiB (WebAir's is 270 KB), member ≤ 2 MiB. A larger archive is `package_too_large`.
- **Verification** (spec §8):
  1. `integrity.files` must list exactly the payload members (all but `integrity.json` and `signatures/publisher.json`), each with the SHA-256 hex of its exact bytes.
  2. The stored `integrity.json` bytes must equal `JCS(parsed)`.
  3. `digest` = SHA-256 hex of `JCS(integrity)`.
  4. The signature is Ed25519 over `UTF8("Agent Package v0.1 publisher signature") || 0x00 || JCS(integrity)`, with the embedded `public_key` (base64, 32 bytes).
  5. `key_fingerprint` must equal `"sha256:" + SHA-256 hex(raw key)`, and the envelope's `digest` must equal the computed digest.
- **Statuses** (exact):
  - `verified`: the integrity holds and the signature is valid for the embedded key;
  - `unsigned`: the integrity holds but there is no `signatures/publisher.json`;
  - `invalid`, with a reason: `package_not_zip`, `package_entry_unsupported`, `package_path_unsafe`, `package_integrity_mismatch`, `package_integrity_not_canonical`, `package_signature_invalid`, `package_fingerprint_mismatch`, `package_version_unsupported`, `package_manifest_invalid`, `package_too_large`;
  - `unavailable`: a transient fetch failure.
- **Trust words** (exact, wherever a verified package is shown): "Signed by key sha256:<first 12 hex>… The signature proves who signed these exact files, not that the publisher is who it says or that the agent is safe. Pin this key in your agent browser only if you trust the publisher." The publisher's name is shown as "<name> (as the package says)".
- **Discovery on a page:** W3GENT reads the site's home page (≤ 512 KB, text/html) and takes at most 3 `<link>` elements whose `rel` contains `agent-package` and whose `href` resolves to the same origin. A pasted URL that itself ends in `.agent.pkg` and is on that origin is checked directly. Other origins are never followed (`package_link_offsite`).
- **Consent:** before the check, the card names the origin and says: "W3GENT's server reads <host>'s home page and its agent package. Nothing is installed or run."
- **What is summarised** (stored, then shown; never executed):
  - `package_id`, `name`, `version`, `description`, `publisher {id, name}`, `entrypoint`, `capabilities`;
  - permissions `[{ id, kind, required, resources }]`;
  - tools `[{ id, side_effects, approval_required, domains }]`, from each tool contract;
  - budget `{ hard_tokens, max_remote_calls, max_parallel_workers }`;
  - model tasks `[{ id, capabilities, context_window }]`;
  - `digest`, `archive_sha256`, `signer_fingerprint`, `checked_at`.

  Strings longer than 300 characters are cut, and lists longer than 50 are cut and noted.
- **Limits** (Worker vars): `WS_PACKAGE_CHECKS_DAY` 30 per workspace; at most 20 stored checks per workspace (the oldest is dropped).
- **The signed index:**
  - **Envelope:** `{ format: "org.webagents:signed-document-v0", content_type: "org.webagents:agent-index-v0", content, signature: { algorithm: "ed25519", key_fingerprint, value } }`.
  - **Signature:** Ed25519 over `UTF8("WebAgents signed document v0") || 0x00 || UTF8(content_type) || 0x00 || JCS(content)`.
  - **Content:**
    - `index_id` `"app.w3gent.index"`;
    - `title` `"W3GENT open index"`;
    - `publisher` `{ name: "W3GENT" }`;
    - `version` `"1.<n>"`, where `n` grows by 1 whenever the entries change or the index is within 7 days of expiry;
    - `issued_at` stays the same for a given version;
    - `expires_at` is `issued_at` + 30 days.
  - **Entries** are only verified packages of sites in W3GENT's public listing, in `package_url` order (neutral), each with `package_id`, `name`, `version`, `description`, `publisher`, `package_url`, `digest`, `archive_sha256`, `signer_fingerprint` and `homepage`.
  - **Key and URLs:** the key is the Worker secret `INDEX_SIGNING_JWK` (an Ed25519 private JWK). It is served at `https://w3gent.vercel.app/index.agents.json`, and the public key at `/index.agents.pub.pem` (SubjectPublicKeyInfo PEM) with its fingerprint in Docs.
- **The audit trail:**
  - `activity` gains `prev_hash` and `hash`, where `hash` = SHA-256 hex of `JCS({ workspace, kind, detail, at, prev })` and `prev` is the previous row's `hash`, or `null` for the first hashed row.
  - The insert succeeds only if the latest row's hash is still `prev`; otherwise it retries, up to 3 times.
  - Rows from before this plan stay unhashed, and the chain starts at the first hashed row.
  - Copy (exact): "W3GENT's activity is hash-linked: each record includes the one before, so a change to an earlier record shows. It is W3GENT's own record, not a third-party attestation."
- **"At most" line** (exact): "At most 24 agent calls, 4 partner calls (1 per partner site) and 90 seconds per message, the pinned runtime's limits." The numbers are read from the pinned runtime by a test, so a runtime change fails the build.
- **Credits** (exact, in Docs `#interop` and the README): "W3GENT reads WebAgentica agent packages (format 0.1) and publishes a WebAgentica signed agent index. WebAgentica is a research prototype by MIT Media Lab's Project NANDA and USI (Apache-2.0, github.com/projnanda/webagentica). W3GENT is independent: not official, not partnered, and it runs no packages. Concepts such as signed packages, run plans and 'requirements are not permissions' are theirs." No WebAgentica logo.
- **New activity kinds:** `package.checked` (origin, status, package_id; no content).

## Review Focus

1. **A hostile archive:** wrong sizes, offsets past the end, a name that differs between the local and central headers, or a huge declared size. It is refused with `package_not_zip` or `package_entry_unsupported`, without reading past the buffer. Tested in Task 1.
2. **A package whose files match but whose signature is for a different digest, or whose embedded key doesn't match its fingerprint:** `invalid`, never `verified`. Tested in Task 1.
3. **A page whose agent-package link points to another site:** not followed, and nothing is fetched there. Tested in Task 2.
4. **The index changes between two requests:** the version grows. The same version always has the same content and `issued_at`, so a WebAgentica browser never sees `document_version_reused`. Tested in Task 5.
5. **Two activity records written at the same moment:** both are kept and the chain still verifies. Tested in Task 4.

---

### Task 0: Record the decisions in the design

**Files:** Modify `docs/superpowers/specs/2026-11-23-w3gent-design.md`: add §7.14 "Interop with WebAgentica (amendment, 26 Nov)".

- [ ] **Step 1:** Write §7.14 from Global Constraints:
  - the supported format and fail-closed rule;
  - server-side reading (no CORS) after consent;
  - the trust words;
  - what's summarised;
  - the signed index (key, URLs, versioning, entries);
  - the audit trail and its honest limits;
  - the "at most" line;
  - the credits and the independence rule.
- [ ] **Step 2: Commit** `docs: design 7.14 WebAgentica interop decisions`.

### Task 1: Reading and verifying an agent.pkg (Worker, pure)

**Files:**
- Create:
  - `worker/src/jcs.js` (`jcs(value) → string`);
  - `worker/src/agent-pkg.js`;
  - `worker/tests/agent-pkg.test.mjs`;
  - `worker/tests/pkg-helpers.mjs`, a test-only builder of ZIP_STORED packages signed with a generated Ed25519 key, so no WebAgentica bytes are committed.

**Interfaces:**
- **Produces:**
  - `readStoredZip(bytes: Uint8Array) → { ok: true, files: Map<string, Uint8Array> } | { ok: false, reason }`;
  - `verifyPackage(bytes) → Promise<{ status: "verified" | "unsigned" | "invalid", reason?, digest?, archiveSha256, signerFingerprint?, summary? }>`;
  - `summarise(files) → Summary`, with the fields and caps in Global Constraints.

- [ ] **Step 1: Write the failing tests:**
  - `jcs sorts keys and serialises strings as JSON does, and refuses non-finite numbers`;
  - `a package built and signed by the helper verifies, with its digest, archive hash and fingerprint`;
  - `an unsigned package with good integrity is unsigned`;
  - `a changed member is integrity_mismatch`, `a missing or extra member is integrity_mismatch`;
  - `a non-canonical integrity.json is integrity_not_canonical`;
  - `a signature over another digest is signature_invalid`, `an embedded key that doesn't match its fingerprint is fingerprint_mismatch`;
  - `a compressed entry, an extra field, a ZIP comment or a directory entry is entry_unsupported`;
  - `a path with "..", a backslash, a leading dot or a case collision is path_unsafe`;
  - `offsets or sizes past the end are not_zip`, and nothing reads out of bounds;
  - `spec_version 0.2 is version_unsupported`;
  - `the summary lists permissions, tools with side effects and domains, the budget and model tasks, cut to the caps`.
- [ ] **Step 2: Run** `cd worker && npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd worker && npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(worker): read and verify WebAgentica agent.pkg 0.1 packages`.

### Task 2: Checking a site for packages (Worker routes)

**Files:**
- Create:
  - `worker/migrations/0010_webagentica.sql`: `package_checks(id, workspace_id, origin, package_url, status, reason, summary_json, digest, archive_sha256, signer_fingerprint, checked_at)`; `activity.prev_hash`, `activity.hash`; `index_meta(id, version, content_hash, issued_at)`;
  - `worker/src/packages.js`;
  - `worker/tests/packages.test.mjs`.
- Modify:
  - `worker/src/index.js`;
  - `worker/tests/helpers.mjs` (migration list);
  - `worker/wrangler.toml` (`WS_PACKAGE_CHECKS_DAY = "30"`).

**Interfaces:**
- Consumes: Task 1's `verifyPackage`, `safeFetchText` (for the page) and a bytes fetch with the same safe-fetch rules (`safeFetchBytes`, added to `safe-fetch.js` with the same address checks, no redirects and a size cap).
- **Produces:**
  - `POST /packages/check { url }` (workspace) → `{ ok, checks: [PackageCheck] }`, where `PackageCheck = { id: "pkc_<12 hex>", origin, packageUrl, status, reason, summary, digest, archiveSha256, signerFingerprint, checkedAt }`;
  - `GET /packages` → `{ ok, checks }`;
  - `DELETE /packages/pkc_…`;
  - reasons `no_agent_package` (the page links none) and `package_link_offsite`;
  - `findPackageLinks(html, pageUrl) → string[]` (exported for tests).

- [ ] **Step 1: Write the failing tests:**
  - `a page with a same-origin agent-package link is checked and stored, and activity records it without content`;
  - `a link to another origin is not followed and nothing is fetched there`;
  - `at most three links are checked`;
  - `a page with no link answers no_agent_package`;
  - `a pasted .agent.pkg URL on the site is checked directly`;
  - `a private address is refused before any fetch`;
  - `the daily limit and the 20-check cap apply`;
  - `another workspace can't see or delete a check`;
  - `a package over 4 MiB is package_too_large without reading it all`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd worker && npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(worker): check a site for WebAgentica packages`.

### Task 3: Agent packages in the app

**Files:**
- Create:
  - `web/src/components/app/PackageCheck.tsx` (the form, the consent and the list);
  - `web/src/components/app/PackageCard.tsx`;
  - `web/e2e/packages.spec.ts`;
  - a fixture site `pkgsite` on port `8808`, whose home page links `/agent.pkg` and `/other.agent.pkg`, and whose third link points to another origin. Its packages are built at fixture start with `worker/tests/pkg-helpers.mjs`, one signed and one unsigned.
- Modify:
  - `web/src/app/app/discover/page.tsx` (a section "Agent packages (WebAgentica)");
  - `web/src/components/app/TrustCard.tsx` (when this workspace has a check for the site's origin: "Publishes an agent package: <status>", linking to Discover);
  - `web/src/server/backend.js` (routes; `packages/check` is slow);
  - `web/src/lib/agentic/reasons.js` (each new reason);
  - `web/e2e/fixture-sites.mjs`.

**Interfaces:**
- Consumes: Task 2's routes.
- **Produces:** UI only.
  - **The card shows:**
    - status;
    - name, version, "(as the package says)";
    - the trust words;
    - "Asks for" (permissions, with required ones first);
    - "Tools" (read or write, and where they connect);
    - "Budget at most" (tokens, remote calls, parallel workers);
    - "Needs a model that can …";
    - digest and archive hash;
    - "W3GENT doesn't run packages. Open it in a WebAgentica browser to run it with your own model."
  - Delete is on the card.

- [ ] **Step 1: Write the failing e2e tests** in `packages.spec.ts`:
  - `checking a site shows its signed package as verified with the signer and what it asks for`;
  - `an unsigned package says so`;
  - `the offsite link isn't followed` (the other fixture's log is empty);
  - `Don't allow checks nothing`;
  - `the trust card of an imported site that publishes a package says so`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd web && npm test`, then the full e2e suite, then `npx eslint src e2e scripts`. Expected: all pass and 0 errors.
- [ ] **Step 5: Commit** `feat(web): check sites for WebAgentica agent packages, with what each asks for`.

### Task 4: A hash-linked activity trail

**Files:**
- Modify:
  - `worker/src/activity.js` (`recordActivity` chains rows; `verifyChain(db, workspaceId) → { ok, count, head, startedAt, brokenAt? }`; `GET /activity/verify`, `GET /activity/export`);
  - `worker/src/index.js`;
  - `web/src/server/backend.js`;
  - `web/src/app/app/activity/page.tsx` (the chain status, the head hash, "Download audit (JSON)", and the exact copy);
  - tests `worker/tests/activity-chain.test.mjs`, plus a line in `web/e2e/foundation.spec.ts`.

**Interfaces:**
- Consumes: Task 1's `jcs`.
- **Produces:**
  - `GET /activity/verify` → `{ ok: true, count, head: "sha256:<hex>" | null, startedAt, intact: boolean, brokenAt: number | null }`;
  - `GET /activity/export` → `{ workspace, records: [{ id, kind, detail, at, prev_hash, hash }] }` (≤ 1000 newest; the chain inside is checked as a whole).

- [ ] **Step 1: Write the failing tests:**
  - `each new record links to the one before and the chain verifies`;
  - `changing an earlier record's detail breaks the chain at that record`;
  - `records from before the chain are left as they are and the chain starts after them`;
  - `two records written at the same moment are both kept and the chain verifies` (two concurrent `recordActivity` calls on the stub D1);
  - `forgetting the workspace deletes its chain`;
  - e2e: `Activity shows the chain intact with its head hash`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** both suites. Expected: all pass, including every earlier test that records activity.
- [ ] **Step 5: Commit** `feat: W3GENT's activity is a hash-linked audit trail`.

### Task 5: W3GENT's signed agent index

**Files:**
- Create:
  - `worker/src/signed-index.js`;
  - `worker/tests/signed-index.test.mjs`;
  - `web/src/app/index.agents.json/route.ts` and `web/src/app/index.agents.pub.pem/route.ts` (public, CORS `*`, cache 1 hour).
- Modify:
  - `worker/src/index.js` (public `GET /index/agents`, `GET /index/agents/key`);
  - `worker/src/listings.js`: the listing check and the daily recheck also check the listed site for packages, as public rows (`workspace_id ''`), within the existing recheck's origin budget;
  - `web/src/server/backend.js`;
  - `web/src/app/app/docs/page.tsx` (`#signed-index`: the URLs, the fingerprint, and how to add the index in a WebAgentica browser);
  - `web/scripts/smoke-live.mjs`.
  - **Folded minors:**
    - Docs say that `index.json`'s order has no meaning;
    - directory entries whose network URL is guessed are marked `"networkUrlGuessed": true` in `index.json`.

**Interfaces:**
- Consumes: Task 1's `jcs` and `verifyPackage` results; Task 2's `package_checks`.
- **Produces:**
  - `signIndex(content, privateJwk) → envelope`;
  - `verifyIndex(envelope, publicRaw) → boolean` (used only by tests and the smoke check);
  - `buildIndexContent(db, now) → content`, with the versioning rule in Global Constraints;
  - `keyFingerprint(publicRaw) → "sha256:<hex>"`.

- [ ] **Step 1: Write the failing tests:**
  - `the envelope verifies with WebAgentica's transcript and the published key, and not as another content type`;
  - `entries are only verified packages of publicly listed sites, in package_url order`;
  - `the same entries keep the same version and issued_at; a change grows the version`;
  - `the version grows within 7 days of expiry`;
  - `with no key set the route answers 503 index_unavailable`;
  - the folded minor: `index.json marks guessed network URLs`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** both suites. Expected: all pass.
- [ ] **Step 5: Commit** `feat: W3GENT publishes its open index as a WebAgentica signed agent index`.

### Task 6: "At most" before runs, and the credits

**Files:**
- Create: `web/src/lib/agentic/limits-line.js` (+ `.d.ts`), with `RUNTIME_LIMITS = { agentCalls: 24, partnerCalls: 4, perPartner: 1, seconds: 90 }` and `limitsLine() → string`; `web/tests/limits-line.test.mjs`.
- Modify:
  - `web/src/app/app/sites/[id]/page.tsx` (the line above "Run live test");
  - `web/src/app/app/compare/page.tsx` (above "Compare");
  - `web/src/app/app/docs/page.tsx` (`#interop` with the exact credits);
  - `README.md` (an "Interoperability and credits" section);
  - `NOTICE` (a line saying the format is implemented from WebAgentica's published specs, with no code copied).

- [ ] **Step 1: Write the failing tests:**
  - `the line has the exact copy`;
  - `the numbers match the pinned runtime`: read `web/public/runtime/engine.js` and `runner.js` and find the per-message limits of 4 partner calls, 1 per partner, 24 agent calls and 90 s by their anchors, failing if they change;
  - e2e (in `discover.spec.ts`): `the site page shows the at-most line before Run live test`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd web && npm test` and the e2e suite. Expected: all pass.
- [ ] **Step 5: Commit** `feat(web): say at most what a run uses; credit WebAgentica`.

### Task 7: Deploy and evidence

**Files:**
- Create: `docs/evidence/plan-07b/` (`README.md`, `ledger.md`, `smoke-live.txt`, `index-verify.txt`, screenshots).
- Modify: `TRACK_H_STATUS.md`, `docs/superpowers/plans/PRIORITIES.md`.

- [ ] **Step 1:** Generate the index signing key with WebCrypto in the scratchpad, never in the repo. Set it with `npx wrangler secret put INDEX_SIGNING_JWK`, then delete the scratch file. Record the public fingerprint in Docs.
- [ ] **Step 2:** `cd worker && npx wrangler d1 migrations apply w3gent --remote`, then `npx wrangler deploy`. Expected: `0010_webagentica.sql` applied, both crons listed.
- [ ] **Step 3:** `cd web && npx vercel deploy --prod`, then `node scripts/smoke-live.mjs`. Expected: all pass. Smoke adds:
  - `/index.agents.json verifies with /index.agents.pub.pem`;
  - `/index.agents.pub.pem is a 32-byte Ed25519 key`.
- [ ] **Step 4: In the built-in browser on production:**
  1. On Discover, "Agent packages": check `https://webagents-webair-production.up.railway.app`. Expected: WebAir Travel Agent 0.8.0, `verified`, signed by `sha256:2e53acce…`, with its permissions (network, model, memory, personal.read, payment …), tools and budget (screenshot).
  2. Activity shows the chain intact (screenshot).
  3. A site page shows the "at most" line.
  4. `index.agents.json` saved and verified by the smoke script (`index-verify.txt`).
- [ ] **Step 5:** Write the README (with an owner check: add `https://w3gent.vercel.app/index.agents.json` in the WebAgentica Chrome Agent Browser's Settings → Search, pinning the published key) and the ledger. Tick Plan 7b and the folded minors in PRIORITIES, update TRACK_H_STATUS, then commit `chore: deploy WebAgentica interop and record production evidence`.

## Minors folded in (from PRIORITIES)

| Minor | Task |
|---|---|
| Plan 4: `index.json` order is listed-first by date; say in Docs that the file's order has no meaning | 5 |
| Plan 4: directory network URLs are guessed and published; mark them as guessed | 5 |

The other minors don't touch this plan's code. They stay for the plan that does, or Plan 8.
