# Provider sites — production source snapshot

This is the source of the two live provider websites. W3GENT uses them as separately hosted test partners. They are not part of W3GENT itself.

| Site | Live URL | Vercel project | Production deployment |
|---|---|---|---|
| VoltParts (parts supplier) | https://voltparts-agentic.vercel.app | `prj_FtfQpBvCimc6zMFFMi2FSJMcffPv` | `dpl_7pwwRZiJ8GeKo8E2uoJ86gq2cgLx` |
| Mendwell (repair service) | https://mendwell-agentic.vercel.app | `prj_oIbhh8ZqKwQUpcfi3a9keK4pohpc` | `dpl_3vNWkn64rdsReGiVnwZg5n6MLeVK` |

Recovered on 23 Nov 2026 through the Vercel API (`/v7/deployments/{id}/files/{uid}`). All 40 files match Vercel's checksums; see `recovery-manifest.json`. The old folders in `assets/Websites/*_Historical_Reference` are earlier, outdated versions. Never deploy them over these sites.

## Layout

```
provider-sites/
├─ voltparts/        Vercel project root (build: node build.mjs, output: public, Node 24.x)
├─ mendwell/         Vercel project root (same build)
└─ backend-worker/   Cloudflare Worker code shared by w3gent-voltparts-api (MODE=a) and w3gent-mendwell-api (MODE=b)
   ├─ index.js       Exact deployed code (sha256 d09df40f…b139b6)
   ├─ schema.sql     D1 table definitions (no data)
   └─ workers.json   Binding names (secret values not stored)
```

## How it works

- `build.mjs` downloads Cognizant's `agentic-web` at the fixed commit `e34299792cb85f6eb27fed896fdedf65880b458b`. It copies `skills/agentify-website/runtime` and the CRUSE `runner.js`/`cruse.js` from the pizza example into `public/runtime/`, patches the approval and chat-UI hooks, and builds and checks `<network>.network.json`.
- `patch-followup.mjs` adds the `W3Flow` UX changes (`flow.js`, `ux.js`, `ux.css`).
- `api/index.js` is a serverless proxy with a fixed list of allowed routes. It forwards requests to the Worker at `BACKEND_URL` with the `x-demo-auth: BACKEND_AUTH` header. It rejects writes from other origins.
- Vercel environment variables (encrypted): `BACKEND_URL`, `BACKEND_AUTH`.

## Known issues (not fixed)

- On both Workers, `BACKEND_SECRET` is a **plain-text** binding rather than an encrypted secret, and both share the same value.
- There's no owner/admin endpoint for changing stock or availability.
- Both manifests use a closed peer policy that only allows each other.
