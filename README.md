# W3GENT — The Agentic Web Engine

**Websites now have agents. W3GENT is where you find them, check them, connect them and put them to work, even after you close the tab.**

It covers the whole life of a capability on the [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web): **discover → verify → connect → reuse → wait → approve → act → receipt**.

**Watch the 2-minute demo:** https://youtu.be/8yUo_jr8lTI

**Live:** https://w3gent.vercel.app · no sign-up · works without an API key, or bring your own

![An alert in W3GENT: the part is back in stock, rechecked just now, with a button to reserve it on VoltParts](.github/screenshots/alert.webp)

## Who it's for

| You are | Today | With W3GENT |
|---|---|---|
| **A shopper** with a broken phone | You refresh a sold-out page and call around for a repair slot | Ask both shops one question. Wait for the part with the tab closed. Get one alert, approve it on the shop's own page, keep the receipt |
| **A small shop** | A platform's assistant decides whether customers ever see you | Your own agent speaks for you. You're listed with no ranking and no paid placement, and you can see how many people are waiting for an item |
| **A developer** building an agentic site | You guess why another site can't call yours | Test any site step by step in your browser, see exactly what fails, and share the report |
| **A blogger or partner site** | You copy prices that go out of date | Put a shop's live stock or free slots on your page, with booking and alerts where the shop allows them |
| **Someone using an AI assistant** | It can't watch a shop for you | Connect it to W3GENT over MCP. It can search sites, check them, read changes and prepare a wait for you to confirm |

## Try it in two minutes

1. Open [New wait](https://w3gent.vercel.app/app/waits/new?pick=screen) and press **Start waiting** for the sold-out screen.
2. In another tab, open VoltParts as the [Shop owner (demo)](https://voltparts-agentic.vercel.app/owner-demo) and press **Restock +5** on that screen. If it already shows stock, press **Set sold out** before step 1.
3. Within about a minute, W3GENT alerts you. Open the alert and press **Reserve on VoltParts**. If you see **Get ready to reserve** first, press that; W3GENT asks before it contacts the shop.
4. Confirm in VoltParts' own window. Any test name and email will do; no payment is taken. The receipt lands in **Receipts**.

**Or just ask.** Open [W3GENT](https://w3gent.vercel.app), press **Ask agent** and send:

> Find me a Zorvane 7A screen at VoltParts, and a screen repair slot at Mendwell for tomorrow.

It asks each shop's own agent after you allow it, shows the free times, and offers to watch the screen if it's sold out. Say yes, press **Start watch**, and you can close the tab. The free AI usually takes about a minute.

The [guided tour](https://w3gent.vercel.app/app/tour) covers the whole trip across both shops.

## What it does

**Discover.** One [open index](https://w3gent.vercel.app/app/discover) of about 250 agentic sites. Every visitor gets their own shuffled order, so no site is always first and nobody can pay to be. The whole index is [public data](https://w3gent.vercel.app/index.json) (CC0). Compare asks several similar sites the same question and shows the answers side by side.

**Verify.** A trust card shows what a site can do, whom it may contact and which private fields it lets out, and where each fact comes from. A live test runs its agents in your browser and reports the seven interoperability checks of the spec. Owners can prove they run a site.

**Connect.** Ask several sites one question. Each site's own agent answers, after you allow it.

![One message answered by both shops: the screen is sold out, with an offer to watch it, and Mendwell's free times to pick from](.github/screenshots/ask-both-shops.webp)

**Reuse.** Turn a site's live info into a link or a widget for any page, even combining two sites. The site decides what may be reused and where, in one public file.

![The widget maker with a live preview from two shops](.github/screenshots/live-widget.webp)

**Wait.** A page's agents stop when the tab closes. W3GENT's waits don't: its server keeps checking the site's public feed and alerts you once. Start one from the chat or from a page. A wait can cover two sites, such as the part in stock *and* a repair slot within two days.

**Approve, act, receipt.** W3GENT rechecks the live value, then the site opens its own window. W3GENT never sees the name or email you type there. The site's receipt comes back, and W3GENT can check it with that site again.

| Confirm on the site itself | Keep the site's receipt |
|---|---|
| ![VoltParts' own confirmation window](.github/screenshots/confirm.webp) | ![The alert after reserving, with VoltParts' reference](.github/screenshots/receipt.webp) |

**For site owners.** See how many people are waiting for each item, which sites call your actions, and alerts when a check starts failing or your files change. Export files for coding agents, WebMCP and MCP.

## Three sites that really talk to each other

W3GENT, VoltParts and Mendwell are separate sites on separate addresses, each with its own agents. The calls go in every direction shown:

```mermaid
flowchart LR
  You([You, in your browser])
  W[W3GENT<br/>discover, verify, wait]
  V[VoltParts<br/>parts and stock]
  M[Mendwell<br/>repairs and slots]
  You --> W & V & M
  W -->|asks, reserves| V
  W -->|asks, books| M
  V -->|repair times| M
  M -->|part price and stock| V
  M -->|"watch this for the visitor"| W
```

- Ask Mendwell about a screen, and its agent asks VoltParts for the part.
- If the part is sold out, Mendwell's agent can ask W3GENT to watch it. You confirm in W3GENT's window, not Mendwell's.
- When the wait fires, W3GENT can tell Mendwell with a signed message, only if you ticked that box, and with no personal data.

VoltParts and Mendwell are demo shops we built. Their stock, prices and bookings are sample data.

## AI models: free, or your own key

- **No key needed.** All three sites run on a free model through their own router. It has a usage limit.
- **Bring your own key.** Open **Ask agent → AI model settings** and connect [Otari](https://otari.ai) or another router. Your key stays in your browser and goes only to the router you chose, never to our server or to another site.
- When one site's agents run inside another, they use *your* model choice. They can't change it and never see your key.

## Connect your AI assistant (MCP)

Server address: `https://w3gent.vercel.app/mcp`

**ChatGPT:** add a custom MCP server and fill in:

| Field | Value |
|---|---|
| Name | `W3GENT` |
| Description | `Find and check agentic websites, see what changed, and prepare a wait` |
| Connection | Server URL: `https://w3gent.vercel.app/mcp` |
| Authentication | `OAuth`. Leave the advanced settings as they are; you approve once in a W3GENT window |

**Claude Code:** `claude mcp add --transport http w3gent https://w3gent.vercel.app/mcp`

Then try: *"Use W3GENT to check https://voltparts-agentic.vercel.app and tell me what I can watch there."*

| Tool | What it does | Sign-in |
|---|---|---|
| `search_sites` | Search the open index, with no ranking | No |
| `check_site` | Check a site's public agent files | No |
| `list_watchable` | See what a site lets people watch | No |
| `start_watch` | Prepare a wait. It creates nothing: a person confirms on W3GENT's page | No |
| `list_events`, `poll_events` | See recent changes on listed sites | No |
| `subscribe_webhook`, `unsubscribe_webhook` | Send changes to your own address, signed | Yes |

Also for other agents:

- **A2A 1.0:** https://w3gent.vercel.app/.well-known/agent-card.json
- **Check API:** `https://w3gent.vercel.app/api/v1/check?site=https://your.site`
- **Badge** (file check only, not a certification): `![W3GENT files check](https://w3gent.vercel.app/badge.svg?site=https://your.site)`

## How it meets the specification

**Official conformance check, 22 Dec 2026:** W3GENT, VoltParts and Mendwell all PASS (P1–P6) with no warnings.

| Spec | In W3GENT |
|---|---|
| **Portable network** (§2) | Four agents published as data: a front agent and specialists for sites, capabilities and waits. [Manifest](https://w3gent.vercel.app/agent-manifest.json) · [network](https://w3gent.vercel.app/w3gent.network.json) |
| **Runs in the browser** (§3) | The official runtime runs the agents in your tab, with 21 site actions they can use |
| **Loads another site's agents** (§3.2) | VoltParts' and Mendwell's agents run inside W3GENT, after you allow each one |
| **Pluggable inference** (§4) | A free model by default, or your own router and key |
| **Privacy and safety** (§5) | Private fields are blocked unless named. Partner text is treated as data. A browser test runs a hostile partner that tries to publish something, and nothing is published without the person's yes |

We also built extensions from §7, which the minimum profile leaves open:

- **Background and event-based agents:** waits, and MCP Events by poll or webhook
- **Cross-site actions:** the owning site's window, bound confirmation and an honest "unknown" outcome
- **Registries and search:** the open index
- **Identity and integrity:** ownership proof, and a warning if a site's files changed since your wait began
- **Accountability:** checkable receipts and a hash-linked activity log you can export
- **Conformance tests, caller analytics, signed-in MCP, A2A and generated forms**
- **Mobile:** W3GENT installs as a web app, with an Inbox for alerts and receipts

## Free to reuse

In [`community/`](community), under Apache-2.0:

- **Watchable feeds:** a format and checker so any site can publish something others can wait for
- **Reuse declaration:** a public file that says which actions other sites may reuse, and where
- **Watch button and embed scripts** for any page
- **Runtime fixes:** tested fixes for the official runtime, such as never repeating a write

Built for the Open Agentic Web Challenge.

## Repository

```
web/            Next.js site + app: Dashboard at /, about page at /about, other app pages under /app, public agent files and the pinned runtime at the root
worker/         Cloudflare Worker "w3gent-api" + D1: workspaces, activity, free demo AI, watches, push
community/      Apache-2.0 building blocks for other sites (schemas, provider helper, embed snippet)
provider-sites/ VoltParts and Mendwell, two demo shops we built, each on its own address
```

## Build and test

Requires Node 22 or newer (CI uses 24) and git.

```bash
npm --prefix web install && npm --prefix worker install
npm test                       # root, Worker and web tests
npm --prefix web run dev       # builds the agent bundle, then http://localhost:3000
```

## Interoperability and credits

W3GENT reads WebAgentica agent packages (format 0.1) and publishes a WebAgentica signed agent index. WebAgentica is a research prototype by MIT Media Lab's Project NANDA and USI (Apache-2.0, github.com/projnanda/webagentica). W3GENT is independent: not official, not partnered, and it runs no packages. Concepts such as signed packages, run plans and 'requirements are not permissions' are theirs.

W3GENT runs on Cognizant's Open Agentic Web runtime (pinned; see `NOTICE`) and cross-references the NANDA Index.

## License

Apache License 2.0; see `LICENSE` and `NOTICE`. The vendored browser runtime keeps its own Apache-2.0 licence. Contributions are accepted under the agreement in `CONTRIBUTING.md`.
