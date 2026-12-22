# W3GENT — The Agentic Web Engine

**W3GENT waits for things so you don't have to.** Tell it what you're waiting for on an agentic website, such as a sold-out part or a repair slot. It keeps checking with your tab closed, alerts you when it happens, and acts only after you say yes. The site's own receipt comes back to you.

**Live:** https://w3gent.vercel.app · no sign-up, no key, no install

![An alert in W3GENT: the part is back in stock, rechecked just now, with a button to reserve it on VoltParts](.github/screenshots/alert.webp)

## Try it in two minutes

1. Open [New wait](https://w3gent.vercel.app/app/waits/new?pick=screen) and press **Start waiting** for the sold-out screen.
2. In another tab, open VoltParts as the [Shop owner (demo)](https://voltparts-agentic.vercel.app/owner-demo) and press **Restock +5** on that screen. If it already shows stock, press **Set sold out** before step 1.
3. Within about a minute, W3GENT alerts you. Open the alert and press **Reserve on VoltParts**.
4. Confirm in VoltParts' own window. Any test name and email will do; no payment is taken. The receipt lands in **Receipts**.

The [guided tour](https://w3gent.vercel.app/app/tour) covers the whole trip across both shops.

## What it does

| | |
|---|---|
| **Ask several sites at once.** One question; each shop's own agent answers, after you allow it. | ![One question answered by the VoltParts and Mendwell agents](.github/screenshots/ask-both-shops.webp) |
| **Confirm on the site itself.** W3GENT never sees the name or email you type there. | ![VoltParts' own confirmation window](.github/screenshots/confirm.webp) |
| **Keep the receipt.** It comes from the site, and W3GENT can check it with that site again. | ![A finished wait with VoltParts' reference](.github/screenshots/receipt.webp) |
| **Share live info.** Put a site's live stock or free slots on any page, with booking and alerts where the site allows them. | ![The widget maker with a live preview from two shops](.github/screenshots/live-widget.webp) |

It also finds agentic sites in an open index, checks a site's agent files, and works on a phone as an installable app.

## Built on the Open Agentic Web

W3GENT is itself a conforming [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) site. Its agents run in your browser. A tab's agents stop when it closes, so W3GENT adds the missing part: a small service that keeps watching.

- [Agent manifest](https://w3gent.vercel.app/agent-manifest.json) and [agent network](https://w3gent.vercel.app/w3gent.network.json)
- **Official check, 22 Dec 2026:** W3GENT, VoltParts and Mendwell all PASS with no warnings and no key.
- **You stay in control:** W3GENT asks before contacting another site, and bookings are confirmed in that site's own window. Your own AI key, if you add one, goes from your browser to the AI router, never to our server.

VoltParts and Mendwell are demo shops we built, each on its own address with its own agents. Their stock, prices and bookings are sample data.

Built for the Open Agentic Web Challenge.

## Repository

```
web/            Next.js site + app: landing at /, app at /app, public agent files and the pinned runtime at the root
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

## For other agents

No account needed. `start_watch` creates nothing: it returns a link a person confirms.

- MCP: `claude mcp add --transport http w3gent https://w3gent.vercel.app/mcp`
- Events: changes to listed sites' feeds. Poll with no sign-in (`events/poll`, or the `poll_events` tool in chat apps); webhooks need an API key or OAuth.
- A2A 1.0: https://w3gent.vercel.app/.well-known/agent-card.json
- Check API: `https://w3gent.vercel.app/api/v1/check?site=https://your.site`
- Badge (file check only, not a certification): `![W3GENT files check](https://w3gent.vercel.app/badge.svg?site=https://your.site)`

## Interoperability and credits

W3GENT reads WebAgentica agent packages (format 0.1) and publishes a WebAgentica signed agent index. WebAgentica is a research prototype by MIT Media Lab's Project NANDA and USI (Apache-2.0, github.com/projnanda/webagentica). W3GENT is independent: not official, not partnered, and it runs no packages. Concepts such as signed packages, run plans and 'requirements are not permissions' are theirs.

W3GENT runs on Cognizant's Open Agentic Web runtime (pinned; see `NOTICE`) and cross-references the NANDA Index.

## License

Apache License 2.0; see `LICENSE` and `NOTICE`. The vendored browser runtime keeps its own Apache-2.0 licence. Contributions are accepted under the agreement in `CONTRIBUTING.md`.
