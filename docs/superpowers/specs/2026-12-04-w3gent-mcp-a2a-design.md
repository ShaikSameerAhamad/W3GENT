# Differentiator 7: MCP, A2A, check API and badge (design, approved by the owner 4 Dec 2026)

**Goal:** an agent that doesn't run W3GENT's browser runtime can use W3GENT's public abilities.

**Not goals:** no login or authenticated MCP (no logins until after the hackathon); no remote chat with W3GENT's agent network; no AI model behind these endpoints; no workspace access.

## Approaches

Inside the existing Worker and site with a small hand-written protocol layer (**chosen**: one address, reuses D1, safe fetch and limits); a separate MCP server (one more thing to deploy and secure); official SDKs in the Worker (heavy dependencies).

## What is public on w3gent.vercel.app

| Address | What |
|---|---|
| `POST /mcp` | MCP Streamable HTTP, stateless. Versions 2026-07-28, 2025-11-25, 2025-06-18. GET and DELETE: 405 |
| `POST /a2a` | A2A 1.0, JSON-RPC binding. Always a direct Message, never a Task |
| `/.well-known/agent-card.json` | the Agent Card for `/a2a` |
| `GET /api/v1/check?site=&network=` | the file check as JSON |
| `GET /badge.svg?site=&network=` | the last check result and its date |

All are CORS `*`, use no cookies and forward none.

## The four abilities (same code for MCP and A2A)

- `search_sites {text?, source?, limit?}`: W3GENT's open index. No ranking: a fresh random order per call.
- `check_site {site, network?}`: the server file check (`site-check.js`). Without `network`, the manifest's first network.
- `list_watchable {site}`: what the provider's own declaration lets people watch.
- `start_watch {site, item, field, op, value, action?}`: **creates nothing**. After checking the declaration, returns the `/watch?…` link where a person confirms.

Site names and descriptions are third-party text; answers say so.

## A2A input

A data part `{ "skill": "check_site", "input": { … } }`, or plain text `search <words>`, `check <address>`, `watchable <origin>`. Anything else gets a help message. `start_watch` only by data part. Task methods answer as a server that never creates tasks; streaming and push are refused with the standard codes.

## Safety and limits

- Every outside address goes through the safe fetch (HTTPS, no private addresses, no redirects, size and time caps).
- Per day: 600 requests per caller and 10,000 in total; 60 fresh checks per caller (5 per site), 30 per checked host, 1,000 in total; 30 declaration reads per caller per host and 300 per host. A caller is an IPv4 address or an IPv6 /64. A refused request writes nothing. Request body at most 16 KB.
- A network file on another host spends that host's allowance too. A declaration is reused for 5 minutes.
- Check results are kept (D1 `site_checks`): a pass for 6 hours, a fail for 10 minutes. The badge reuses a pass for 24 hours and a fail for 1 hour, and shows the last result, dated, when a fresh check isn't allowed. Rows older than 30 days are deleted daily. A cached badge view writes nothing.
- Not covered: many callers together can still use up a day's shared totals; a firewall rate limit would be the next step.
- A browser `Origin` that isn't an http(s) origin is refused (403).
- The badge says only "passed" or "failed" the **file check**, with the date. Never "verified", "certified" or "conformant". It contains no third-party text.

## Manifest

`agent_mcp.available: true` with `url`, `transport`, `tools` and a note that these are W3GENT's public tools, not a remote chat with its agents. Must still pass `build_network.mjs --check` and `check_partner` both ways.

## Folded in

O3 minor: the MCP starter kit echoes any protocolVersion and answers batches with 202.
