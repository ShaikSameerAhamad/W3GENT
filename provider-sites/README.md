# Provider sites: VoltParts and Mendwell

These are two independent agentic websites that conform to Cognizant's Open Agentic Web MVP spec (profile 0.3; 0.2 differs only in typos). W3GENT connects to them as partner sites.

| Site | Live | Vercel project | Worker | D1 database |
|---|---|---|---|---|
| VoltParts (parts supplier) | https://voltparts-agentic.vercel.app | `voltparts-agentic` | `w3gent-voltparts-api` (MODE `a`) | `w3gent_voltparts` |
| Mendwell (repair service) | https://mendwell-agentic.vercel.app | `mendwell-agentic` | `w3gent-mendwell-api` (MODE `b`) | `w3gent_mendwell` |

A visitor's own key goes straight from the browser to the provider they pick; no site offers a key relay (removed 18 Dec 2026: the challenge disqualifies an entry whose server sees a visitor's key). The old relay in `../nvidia-relay` is no longer used by any page.

## What each site offers

- **The agent network**: `agent-manifest.json`, `<network>.network.json` and `links.json`, published with CORS `*`. Each runs in the visitor's browser on Cognizant's runtime, pinned at `e34299792cb85f6eb27fed896fdedf65880b458b`.
- **Free demo AI**: works without a key. The page calls its own `/api/llm/v1`, and the Worker adds the owner's NVIDIA key (model `nvidia/nemotron-3.5-super-vl-120b-a12b`). At its limit, off or down, it answers in the chat and asks for the visitor's own key. Visitors can pick their own provider in Settings; their key goes straight from the browser to that provider.
- **Shared reads**: partner sites (and W3GENT) can call each site's read actions (catalog, stock, services, slots).
- **Shared booking**: VoltParts' `reserve_part` and Mendwell's `book_appointment` open in the provider's own window. The visitor types their details there and the receipt is saved there; the calling chat gets only the reference. Allowed callers are listed in `public/bridge/callers.js`.
- **Owner admin** at `/admin` (password):
  - VoltParts: change stock, logged as `stock_events.source='admin'`.
  - Mendwell: see appointments and block or unblock slots.
- **Shop owner (demo)** at VoltParts `/owner-demo`, behind a labelled "View as: Customer / Shop owner (demo)" switch: anyone can set a listed sample part's stock (0 to 99), so one person can test both sides of a watch. No password, stock only, 30 changes per 10 minutes per visitor, logged as `stock_events.source='demo-owner'`.
- **Watch source**: `https://voltparts-agentic.vercel.app/api/public/availability.json` (stock per SKU, with a revision; CORS `*`).

## Layout

```
provider-sites/
├─ shared/        files both sites use; node scripts/sync-shared.mjs copies them into each site (a test fails on drift)
├─ voltparts/     Vercel project root: public/, api/, build.mjs, patch-*.mjs, vercel.json
├─ mendwell/      Vercel project root
├─ backend-worker/ the Cloudflare Worker: src/, migrations/, wrangler.toml, tests/
├─ scripts/       build-local, sync-shared, smoke-live, rotate-backend-key, ensure-build
└─ tests/         site, API, patch, bridge, header and conformance tests (including Cognizant's linking harness)
```

## Build and test

```shell
npm run build      # builds both sites as Vercel does, into .build/ (needs git and network)
npm test           # 121 tests: Worker, functions, patches, bridge writes, CSP, conformance
node scripts/smoke-live.mjs [voltparts origin] [mendwell origin]   # 26 live checks, no writes
```

The Vercel build chain (in `package.json` and `vercel.json`) is `node build.mjs && node patch-runtime.mjs && node patch-followup.mjs && node test-flow.mjs`. Every patch fails the build if its anchor is missing.

## Deploy

Order matters: migrations first, then the Workers, then the sites.

```shell
cd backend-worker
npx wrangler d1 time-travel info DB --env voltparts        # note the bookmark (restore point)
npx wrangler d1 migrations apply DB --remote --env voltparts
npx wrangler deploy --env voltparts                        # then the same for --env mendwell
cd ../voltparts && npx vercel deploy                       # preview; check it, then: npx vercel promote <url>
```

## Secrets (never in files)

| Secret | Where | Set by |
|---|---|---|
| `NVIDIA_API_KEY` | Worker, each env | owner: `npx wrangler secret put NVIDIA_API_KEY --env voltparts` (and `mendwell`) |
| `ADMIN_PASSWORD` | Worker, each env | owner: `npx wrangler secret put ADMIN_PASSWORD --env …` |
| `ADMIN_SESSION_KEY` | Worker, each env | `node scripts/rotate-backend-key.mjs <site> --session-key` (rotating it signs admins out) |
| `BACKEND_KEY` / `BACKEND_AUTH` | Worker secret + Vercel env (same value) | `node scripts/rotate-backend-key.mjs <site>`, then redeploy the site |

## Free AI limits and off-switch

- Per IP: 120 model calls per 10 minutes and 900 per day. Per site: 9,000 per day. `max_tokens` ≤ 3,072. Each limit is set in `wrangler.toml`.
- The narrowest limit is checked first, so one noisy IP cannot use up the site's daily quota.
- To turn it off after the hackathon, use either:
  - `FREE_LLM_ENABLED = "false"` in `wrangler.toml` and redeploy, or
  - `npx wrangler secret delete NVIDIA_API_KEY --env <site>`

  Visitors then see "The free demo AI is turned off. Add your own key in AI model settings."

## Rollback

- **Sites:** `npx vercel rollback <deployment>`. Deployments made before 23 Nov 2026 used the retired plain-text secret, so roll back only to a deployment from this release or later.
- **Workers:** `npx wrangler rollback --env <site>`.
- **Data:** `npx wrangler d1 time-travel restore DB --env <site> --bookmark <bookmark>`. The bookmarks taken before the foundation migrations are in `RELEASE.md`.
- The migrations only add things, so older Worker code still runs on the new schema.

## Known limits

- The runtime closes a shared-booking window when it returns the result. The window shows the receipt for 15 s, or until the visitor clicks **Close**.
- When no visitor model is set, partner sites calling these networks inherit the NVIDIA model name from the network files.
- `runtime/sandbox-worker.js` has no dedicated CSP rule. These networks use no coded tools.
