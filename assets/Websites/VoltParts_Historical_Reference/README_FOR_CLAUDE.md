# VoltParts — HISTORICAL reference source (NOT current production snapshot)

This archive contains source from the earlier local pair implementation (`W3GENT_A_B_Official_Rebuild_Source.zip`). It is provided as a reference so Claude can understand the initial architecture. It is **NOT** the exact source currently deployed at https://voltparts-agentic.vercel.app.

DO NOT deploy it over the live project or assume its local Node/SQLite persistence matches production.

## Verified LIVE infrastructure (23 Nov 2026)

- Live website: https://voltparts-agentic.vercel.app
- Vercel project ID: `prj_FtfQpBvCimc6zMFFMi2FSJMcffPv`
- Verified production deployment ID: `dpl_7pwwRZiJ8GeKo8E2uoJ86gq2cgLx`
- Backend Cloudflare Worker: `w3gent-voltparts-api`
- Cloudflare D1 database: `w3gent_voltparts`
- Database UUID: `ab1b14dc-069a-4a51-be47-9f2df34539f9`
- Vercel team ID: `team_41gjjuf4TJ3X86fsz3FZdYJI`
- Cloudflare account ID: `160c28743bdea4a84112128336f581dd`

## IMPORTANT gaps to recover from live deployments

This historical archive **does not include** the latest serverless Vercel `src/api/index.js`, CRUSE interaction patches, live `flow.js`, production `ux.js`/`ux.css`, the exact current HOCON/manifest, the official generated runtime, or the Cloudflare Worker code and D1 migrations.

Ask Claude to retrieve source from the Vercel deployment ID using an authenticated Vercel integration and retrieve Cloudflare Worker script `w3gent-voltparts-api` using an authenticated Cloudflare integration. Then compare deployment source and static build assets. The live source build includes `src/build.mjs`, `src/patch-runtime.mjs`, `src/patch-followup.mjs`, `src/test-flow.mjs`, `src/public/`, and `src/api/index.js`.

Do not download server-side secrets or real customer data; use environment-variable names only. Do not touch production D1 data. Save recovered latest source in a separate version-controlled folder.

For a runnable HISTORICAL local combined reference, use the original combined ZIP (contains both sites and shared code). This per-site reference includes historical shared/server code that may still refer to the other site.

### W3GENT context

These two business sites are independent integration fixtures used to prove agent discovery, browser agent execution, CRUSE, cross-site consent, database-backed actions, and verified receipts. W3GENT is the future developer-facing reusable layer, not these two sites themselves.
