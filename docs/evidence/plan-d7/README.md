# Differentiator 7 evidence: MCP, A2A, check API and badge

**Design:** `docs/superpowers/specs/2026-12-04-w3gent-mcp-a2a-design.md` · **Plan:** `docs/superpowers/plans/2026-12-04-w3gent-d7-mcp-a2a.md`
**Deployed 4 Dec 2026:** migration `0018_site_checks.sql` (restore bookmark before it: `0000005c-0000010c-00005137-620a2af827f528842082fb5ab119ba72`), `w3gent-api` `3502abaa` (rollback: `4e44f79a`), https://w3gent.vercel.app. Provider sites unchanged.

## What shipped
- `/mcp` (Streamable HTTP, stateless; 2026-07-28, 2025-11-25, 2025-06-18) and `/a2a` (A2A 1.0, JSON-RPC) with `/.well-known/agent-card.json`.
- Four abilities: `search_sites`, `check_site`, `list_watchable`, `start_watch` (creates nothing; returns the `/watch` link).
- `/api/v1/check` and `/badge.svg`.
- `agent_mcp.available: true`, Docs section, README lines.
- The MCP starter kit now answers only versions it speaks and refuses batches (O3 minor).

## Checks
- `npm test`: root 8, Worker 457, web 337. Browser tests 115/115. The build's `build_network.mjs --check` passes.
- Live smoke on production, all passing: [smoke-live.txt](smoke-live.txt).
- Official MCP SDK 1.32.2, official A2A SDK 1.3.0 and the pinned runtime's MCP client connect to production: [official-clients.txt](official-clients.txt).
- `check_partner` both ways: [from Mendwell](check-partner-w3gent-from-mendwell.txt), [from W3GENT](check-partner-mendwell-from-w3gent.txt).
- Production browser: a `start_watch` link opens the draft with VoltParts' live value (Start not pressed); the Docs section renders with no console errors.
- [Agent Card](agent-card.json) and [badge](badge.svg) as served.

## Fresh review
No critical findings. Four important ones, all about one caller using up shared limits or database writes, fixed with failing tests first (`worker/tests/agent-limits.test.mjs`): per-caller shares per site, IPv6 counted by /64, refused requests write nothing, bad arguments read nothing, declarations reused for 5 minutes. Minors fixed: the network file's host is counted, one manifest read per check, badge fail kept 1 hour, HEAD, Docs wording, starter kit versions.

## Not done
- No authenticated MCP (no logins until after the hackathon) and no remote chat with W3GENT's agents.
- Not connected from Claude Code, Claude Desktop or Cursor themselves (SDK clients only).
- Many callers together can still use up a day's shared totals and the Worker's free request quota; the firewall limit below is per caller.
- No alerts on these addresses and no load test.

## Firewall rate limit (added 4 Dec, owner approved)
Vercel WAF rule "Agent endpoints rate limit": 300 requests per 10 minutes per IP on `/mcp`, `/a2a`, `/api/v1/check`, `/badge.svg`, then 429. Counted per region. Live test: [rate-limit.txt](rate-limit.txt) (300 pass, the rest 429; the rest of the site unaffected). Undo: `vercel firewall rules` from `web/`.

## Rulings
- A2A: a missing `A2A-Version` header is served as 1.0 (lenient). The official SDK sends it.
- A2A and MCP answers come from fixed code, no model.

## Deferred minors
- A check upserts two row writes (index on `checked_at`).
- `id: null` JSON-RPC requests are refused as invalid.
- Older public routes still count refused requests (the same pattern the review found here).
