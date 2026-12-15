# Feature map: today's app → refined mockup (15 Dec 2026)

Every feature found in the live app and the code (`web/src/app/app`, `web/src/components`) has a place in the mockup. Nothing is removed.

## Shell
| Today | In the mockup |
|---|---|
| Site switcher (your sites, verified, add a site) | Top-left switcher: **You**, then **Your sites** (Mendwell, VoltParts, verified), then **Add your site** |
| Search or ask (Ctrl K, command palette) | Top bar **Search or ask**, Ctrl K; results for waits, receipts, tour, and "Ask the agent" |
| Agent files menu (manifest, network, runtime, links, A2A/MCP, docs, source) | Top bar **Agent files**, all 7 links |
| Bell (alerts) | Bell opens the **Inbox** |
| Ask agent drawer: Chat, Agent activity (agents, graph and origins, execution log and export), AI model settings (saved setup, providers, key), "Chat can ask", add a site, execution trace, clear history | **Ask agent** drawer with the same three tabs and all their parts |
| Tutorial and replay | **Get started** card on Home (hideable); **Replay the tutorial** in Help & docs |
| Install the app | **Install app** in Inbox and in Settings → Notifications |

## You
| Today | In the mockup |
|---|---|
| Dashboard (counts, your sites, watches, recent activity, workspace, public files) | **Dashboard**: needs-you alert, counts, waits, latest receipts, your sites, recent activity. Workspace details and public files move to Settings → Workspace |
| `/app` front door (redirect with placeholder) | Opens **Dashboard** directly; no placeholder |
| Wait (picks: part, slot, full trip), Wait detail (progress, recheck, reserve in the provider's window, "Need it fitted? Book at Mendwell") | **Waits → New wait** (the picks), **wait detail** (progress, recheck, reserve, Mendwell follow-up) |
| Watches: create from a declared feed, WooCommerce product watch (price or stock, price operator, 15 min or hourly, preview), list, watch detail (last value, checked time, provider time, feed, offered action, resume/pause, delete, alert history), event page (act on an alert, cancel) | **New wait** (any site's feed; WooCommerce form with every field), **Waits** list (running, paused, done), **wait detail** (all fields, pause, delete, alert history), **alert page** (act, cancel, evidence) |
| Two-site watches (D4) | New wait card "Part in stock and a slot soon", and a row in Waits |
| Event callbacks to the calling site, "also tell <site>" (D3) | Toggle in New wait; "also telling VoltParts · signed" on the wait detail; watch link in Who's waiting |
| Inbox: All, Alerts, Receipts, Not now, waiting items | **Inbox**: All, Needs you, Alerts, Receipts; Not now; Mark all seen |
| Receipts wallet: provider check, check all, export, evidence at confirm, sources (alerts, embeds, partner calls, two-site plans) | **Receipts**: same, with a filter by source |
| Drift Guard (files changed → re-consent) | Wait detail "Site's files … unchanged since you started"; Health → files note |

## Explore
| Today | In the mockup |
|---|---|
| Discover: add by address and import (with consent), agent package check, open index (filters, shuffle, how it works, download index.json), trust card | **Discover**: same, with a trust card per site |
| Connections between sites (ConnectionPanel) | Trust card "Connections … Connect to…" |
| Compare (ask several sites), pair check (PairComposer) | **Compare**: multi-site question, answers with trace, "Can these two work together?" check |
| Full trip (6 steps) | **Guided tour**, the same 6 steps with progress |
| Onboarding: add your site, files check, prove ownership (copy, download, check), "try one" | **Add your site** |

## Your site (owner)
| Today | In the mockup |
|---|---|
| Overview: health status, next step, period switch, tiles (waiting, calls, alert → receipt), calls chart, calls by site, Who's waiting, Who called, "What other sites can call", "The chat already uses this site", health card, "Since your last visit", public dashboard toggle and link | **Overview**: all of these; next step becomes a 5-item checklist |
| Who's waiting: counts table, demand key, own-admin panel | **Who's waiting**: table, watch link, demand key |
| Callers: table by calling site, actions, outcomes, last seen, hook label | **Callers**: same, plus period switch and the call hook status |
| Actions & kit: read capabilities, share composer (link or embed, presets, allowed sites, snippet and iframe, preview, revoke), shares of this site (pause, revoke), export kit (SKILL.md, WebMCP, MCP Worker, w3gent.json, call hook), kit drift warning | **Actions & kit** with three tabs: Actions, Shares, Export kit; all of the same parts |
| Health: files 9/9, ownership, open index listing (public listing), trust card and agent package check, network and full test, test trace, site graph, declared links, conformance report (MVP §6), check again | **Health**: the unfinished full test on top, then each section, expandable |
| Owner push alerts | Settings → Notifications → Owner alerts per site |
| Public dashboard `/d/…`, embed view `/e/…` | Unchanged public pages; linked from Overview and Shares |

## Settings and help
| Today | In the mockup |
|---|---|
| Workspace (id, created, counts, clear), AI model, Notifications (on/off, test, owner alerts), Developer access (API keys, connected apps, webhooks), Activity (chain, head, download audit, records), public agent files | **Settings** with tabs: Workspace, Notifications, AI model, Developer access, Activity record |
| Help & docs (28 sections) | **Help & docs**: the same sections, grouped into 6 topics, with search |
