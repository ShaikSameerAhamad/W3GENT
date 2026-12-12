# W3GENT — The Agentic Web Engine

W3GENT is one place for the whole life of a capability on the open agentic web: **discover → verify → connect → reuse → watch → approve → act → receipt**.

- **Developers** paste an agentic site's URL. W3GENT checks it in a real browser, after a consent card, and shows its agents, partners and actions. It proves a connection works, or shows exactly why it fails.
- **Site owners** turn a capability their site already allows into a share link or an embed, and can revoke it.
- **End users** watch a public condition. When it changes, they get a notification, approve the provider's own action and get the provider's real receipt.

W3GENT is itself a conforming [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) site. Its own agents run in your browser and work on W3GENT's records:

- manifest: https://w3gent.vercel.app/agent-manifest.json
- network: https://w3gent.vercel.app/w3gent.network.json

> Status: in development for the Open Agentic Web Challenge. `TRACK_H_STATUS.md` records what is built and proven. Features not listed there as done are not live yet.

## Repository

```
web/            Next.js site + app: landing at /, app at /app, public agent files and the pinned runtime at the root
worker/         Cloudflare Worker "w3gent-api" + D1: workspaces, activity, free demo AI (later: watches, push)
community/      Apache-2.0 building blocks for other sites (schemas, provider helper, embed snippet)
provider-sites/ VoltParts and Mendwell, two independent agentic sites W3GENT works with
nvidia-relay/   bring-your-own-key relay for NVIDIA
docs/           design, plans and evidence
assets/         design handoff, brand kit and 3D source (large binaries are kept out of git)
```

## Build and test

Requires Node 22 or newer (CI uses 24) and git.

```bash
npm --prefix web install && npm --prefix worker install
npm test                       # root, Worker and web tests
npm --prefix web run dev       # builds the agent bundle, then http://localhost:3000
```

Design: `docs/superpowers/specs/2026-11-23-w3gent-design.md`. Build roadmap: `docs/superpowers/plans/2026-11-23-w3gent-roadmap.md`.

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
