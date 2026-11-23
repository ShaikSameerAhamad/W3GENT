# Acceptance and conformance gates (November 22, 2026)

## What was actually executed in the offline build environment

- 30 deterministic Node tests on business logic, HTTP behavior, static source contract and privacy gate: **passed**.
- Both HTTP servers returned `200 OK`; catalogue and appointment service endpoints returned structured live database data.
- Chromium headless screenshot attempt: **blocked/stalled in the build environment**. UI visual interaction was NOT verified here.
- GitHub DNS and outbound networking are disabled in the build environment. Official Cognizant runtime source could be read through the connected GitHub tool for design but could not be downloaded into the project ZIP. The `setup:official` script pins a specific reviewed official SHA and will fetch it on a developer machine. **Official runtime not executed in this build environment.**
- No real LLM API key supplied or used. Real AI and cross-origin browser execution remain **untested**.
- Neither website is publicly deployed. All receipts refer to demo records stored in local SQLite.

## Phase A: complete offline

- [x] Two separate existing working websites, with different catalogs and business operations
- [x] Persistent SQLite inventory, revision counters, stock events and customer-proofed reservations
- [x] Persistent independent appointments and deterministic labor-only quotes
- [x] Same-origin private write APIs; public CORS only on published files and public stock feed
- [x] Branded floating AI control bottom-right; expand/collapse; separate settings; trace-driven edge lighting implementation
- [x] Two-agent HOCON source per website; manifests, closed peer policy, bridge action code and restricted write windows
- [x] Offline Node business/API/structural test suite

## Phase B: official runtime installation and conformance — MUST PASS

- [ ] `npm run setup:official` pulls PIN e34299792cb85f6eb27fed896fdedf65880b458b and builds two generated networks
- [ ] `npm run validate:official` passes without errors; address warnings
- [ ] `npm run test:official` passes against copied official runtime modules
- [ ] `node scripts/validate-partners.mjs` verifies both origins with CORS and bridge checks
- [ ] User provides a tool-capable LLM key in **separate Settings**. Both chat UIs call real models using that key
- [ ] Live CRUSE form, choice, table and agent handoff all render correctly inside bottom-right panel and fullscreen
- [ ] Decline external consent before any partner fetch; verify in Network panel / request logs
- [ ] Allow peer B→A compatibility and price lookups, observe real backend values
- [ ] Provider A booking window collects customer details on A's origin, not B; B gets reference only
- [ ] A→B reverse peer communication, with B's own appointment window
- [ ] Invalid manifest/network, denied origin, cycle, over-budget request stop with visible error
- [ ] No BYOK credential in peer HTTP requests, logs or shared payload; no private sly_data bleed
- [ ] Check official runtime's local cookie caveat on different local hostnames

## Phase C: production/public HTTPS — MUST PASS

- [ ] Real persistent hosted database, HTTPS endpoints, correct public origins in all files
- [ ] Cognizant public metadata and generated discovery files accessible from different origin with CORS
- [ ] `bridge/action-bridge.html` frameable from approved origins; other pages guarded
- [ ] Production environment same-origin POST acceptance and CSRF rejection
- [ ] Approved W3GENT origin added as `callerOrigins` to write actions, never wildcard
- [ ] User-visible responsive test on desktop + mobile including keyboard focus and dialog escape
- [ ] Real network and LLM provider costs bounded; provider CORS tested
- [ ] Server-side authentication/rate-limits for real customers (demo only otherwise)

## Future W3GENT integration

- `Discover`: public manifests and network definitions from both origins.
- `Connect`: official partner network execution and explicit bridge permissions.
- `Create`: W3GENT can render an authorized provider action adapter/widget. The provider retains final authority. A custom widget generator is **not** implemented here.
- `Act`: public stock revision feed is available, and a provider reservation can be approved and evidenced. Background polling/watching belongs to the future W3GENT platform, not these two sites.

This document distinguishes implemented features, locally tested behavior and unverified interoperability. No official-conformance claim is made until the relevant checkboxes are witnessed passing.
