# O3 evidence: the Export kit and the call hook

**Plan:** `docs/superpowers/plans/2026-12-03-w3gent-o3-export-kit-call-hook.md`
**Design:** owner workspace design §10 and §16
**Branch:** `feat/w3gent-export-kit`
**Deployed 3 Dec 2026:** migration `0014_kit_hook.sql` (restore bookmark before it: `00000054-0000052e-00005136-abcc89f9cd4b1de68c0abe11fac532bd`), `w3gent-api` `31c66eae`, `w3gent-ops` `10160817`, https://w3gent.vercel.app, and the VoltParts and Mendwell sites.

## What shipped

- **Export kit** in Actions & kit: SKILL.md with schemas, the WebMCP snippet (upstream PR #107), an MCP server starter, a validated w3gent.json with a live feed check, and a zip.
- **Call hook** for verified sites, installed on VoltParts and Mendwell. Callers shows hook-reported sites; Health says when the kit is out of date.

## Checks

| Check | Result |
|---|---|
| Worker unit tests | 381/381 |
| Web unit tests | 313/313 |
| Provider tests | 146/146 |
| Browser tests (Playwright) | 105/105 |
| Type check | clean |
| Live smoke | W3GENT ([smoke-live.txt](smoke-live.txt)) and both provider sites ([smoke-providers.txt](smoke-providers.txt)) pass |
| Fresh whole-branch review | "With fixes": 0 critical, 3 important, fixed with tests that failed first ([ledger.md](ledger.md)) |

## Production

1. Three real bridge reads from Mendwell to VoltParts appear in VoltParts' Callers as "hook" ([01](01-callers-hook.jpg)).
2. VoltParts' kit lists its four shared actions; w3gent.json validates ([02](02-export-kit.jpg)).
3. The kit at phone width ([03](03-phone-kit.jpg)).

## Not checked here

- The zip download on production (covered by the browser tests).
- The generated MCP starter deployed to a real account, and WebMCP in a Chrome trial.

## Note

Both sites are verified in the built-in browser's workspace of 3 Dec, and their hook files carry that workspace's report keys. To manage a site from your own browser, verify it there; making a kit there gives another valid key.
