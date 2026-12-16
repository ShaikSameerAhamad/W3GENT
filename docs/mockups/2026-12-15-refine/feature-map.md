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

## Final mapping in the built app (16 Dec 2026)

Each row was checked in the code on branch `feat/saas-refine` and, where marked, by a Playwright test. ✓ = in place; ◐ = in place with a recorded difference; ✗ = not built (reason given).

| Feature | Where it lives now | Proof | |
|---|---|---|---|
| Site switcher, Add your site | Sidebar **My sites** menu (`MySites`) | refine-shell, workspace-shell | ✓ |
| Search or ask (Ctrl K) | Top bar, `CommandPalette` | workspace-shell | ✓ |
| Agent files (7 links) | Top bar; phone **More** sheet | header | ✓ |
| Bell → Inbox, unread badge | Top bar link "Alerts", sidebar badge | o2, refine-inbox | ✓ |
| Ask agent drawer (Chat, activity, AI model, Chat can ask, New chat) | `AskPanel` | polish, workspace-shell | ✓ |
| Tutorial, Replay the tutorial | `Tutorial`; Help & docs button | polish, refine-pages | ✓ |
| Get started card (hideable, tour done) | Dashboard | refine-dashboard, trip | ✓ |
| Install the app | Inbox (`InstallOffer`) and Settings → Notifications | o2 | ✓ |
| Dashboard (needs you, counts, waits, receipts, sites, activity, since your last visit) | `/app` (`Dashboard`, `EmptyDashboard`) | refine-dashboard | ✓ |
| New wait: the picks, any site's feed, WooCommerce form | `/app/waits/new` (one **Product or site** box, Try chips, `SentenceBuilder`, `ShopWatchComposer`) | wait, shop-watch, watches | ✓ |
| Waits list | `/app/waits` with Running, Paused, Stopped | watches, shop-watch | ◐ "Done" tab: the list API has no done state; a finished wait shows Done on its own page |
| Wait detail (progress, recheck, reserve, Mendwell follow-up, every field, pause, delete, alert history, Drift note) | `/app/waits/:id` | wait, watches, shop-watch | ✓ |
| Alert page (act, cancel, evidence, two-site steps) | `/app/waits/:id/alert/:eid` | watches, o4, shop-watch | ✓ |
| Two-site waits | New wait **Part and slot together**; Compare's pair check | wait (to consent; Worker tests for pairs) | ◐ no local repair fixture for a full browser run |
| "Also tell <site>" from New wait | — | — | ✗ the Worker's in-app `POST /watches` has no callback field; watches started from another site's window still tell it (called-by) |
| Started from / told when this fires, Stop telling | Waits row ("started from"), wait detail card | called-by, watches | ✓ |
| Inbox (All, Needs you, Alerts, Receipts, Not now, Mark all seen) | `/app/inbox` | refine-inbox, o2 | ✓ |
| Receipts (provider check, check all, export, evidence, sources) | `/app/receipts` | refine-inbox, o2 | ✓ |
| Discover (address import with consent, package check, open index filters, shuffle, how it works, index.json, NANDA search) | `/app/discover` | discover | ✓ |
| Discover categories and tags, pairing banner | `OpenIndex` chips, Uncategorised count, tags from declared action names | discover | ✓ |
| Trust card, connections | Site Health (`TrustCard`, `ConnectionPanel`) | discover | ✓ |
| Compare (question, answers with timing, pair check, feed rows) | `/app/compare` | compare, discover | ✓ |
| Guided tour (6 steps) | `/app/tour` | trip | ✓ |
| Add your site (files check, ownership, try one) | `/app/add-site` (`Onboarding`) | foundation, discover | ✓ |
| Site Overview, Who's waiting, Callers, Actions & kit, Health | `/app/s/:id/…` | o2, o3, o5, discover, workspace-shell | ✓ |
| Health: failing section first; listing category | Health (`fixFirst`, `ListingPanel`) | refine-site, discover | ✓ |
| Read-only example (Overview, Who's waiting, Health) | `/app/example…`, labelled Example · read-only | refine-site, refine-dashboard | ✓ |
| Owner push alerts | Settings → Notifications | o2 | ✓ |
| Public dashboard `/d/…`, embed `/e/…` | Unchanged | o2, reuse | ✓ |
| Settings tabs | `/app/settings?tab=…` (old #anchors still work) | refine-pages, o2, events | ✓ |
| Help & docs with search | `/app/docs` (`DocsSearch`) | refine-pages | ◐ sections kept in their topic order; no new group headings |
| Old routes | Permanent redirects keeping query and hash | refine-routes, workspace-shell | ✓ |
