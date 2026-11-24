# W3GENT | Independent agentic provider pair

- **Website A: VoltParts** — electronics replacement parts, explicit compatibility, stock and provider-owned reservations.
- **Website B: Mendwell** — repair services, labor-only quotes, actual technician slots and provider-owned appointments.
- **Purpose:** Real, separate agentic websites that can later be used to test W3GENT's Discover / Connect / Create / Act capabilities.
- **Demo data:** Not real products, customers, payments or services. All records are illustrative. The services can be used manually when the AI runtime is unavailable.

## Important: official runtime setup

This project intentionally **does not contain a substitute agent runner**. The official Cognizant repository's patched browser runtime is copied without modifications by `npm run setup:official`. The required files are fetched at a pinned upstream commit:
`e34299792cb85f6eb27fed896fdedf65880b458b` (repository state inspected 22 November 2026).

The build was prepared in an environment without GitHub network access, so the upstream runtime could not be bundled or tested here. **Official interoperability is NOT YET VERIFIED**. Complete the steps below before treating either site as agentic-ready.

### Requirements

- Node.js 22 or newer (for Node built-in `node:sqlite` and the official skill)
- Git installed and available on your PATH
- Internet access for the first `setup:official` run and your LLM provider
- Your own LLM key or OpenRouter authorization for live agent conversations

### Run on Windows

Option 1: Double click `OPEN_BOTH_WINDOWS.bat` (needs Node.js, Git and initial internet access).

Option 2: Commands from the extracted project root:

```shell
npm run setup:official
npm run validate:official
npm test
npm run dev
```

Browse **VoltParts** `http://127.0.0.1:4101` and **Mendwell** `http://localhost:4102`. These intentionally use separate loopback hostnames: the official development runtime has a BYOK cookie caveat if different sites use the same host on different ports.

The assistant launcher is in the **bottom-right** corner. Expand it using the top-right icon, or choose **Settings** to configure Otari, OpenRouter, OpenAI, Anthropic, Groq, Google AI Studio, or a custom router. The official runtime itself controls LLM calls, chat context, consent and CRUSE rendering. Our CSS/JS only changes its presentation and location.

### Validate the live cross-site integration

With both servers running (in another terminal):

```shell
node scripts/validate-partners.mjs
```

1. Configure an LLM in **both** websites' agent settings. Use a low-budget key for local tests. Never paste a key into chat.
2. On Mendwell ask: **"Ask VoltParts which display fits my Google Pixel 7a and whether it is in stock."**
3. The official consent card should show VoltParts **before** the remote manifest is fetched. Declining must result in no remote contact.
4. Approving must run the supplier network in Mendwell's browser using the caller's chosen provider/router. The supplier bridge can share public reads.
5. Attempt a part reservation. The supplier must open **its own** action window to collect contact details and produce a real database receipt. No private contact details go to Mendwell's agent.
6. Independently test a Mendwell technician appointment, a second same-slot booking (must fail), unavailable parts, duplicate requests and stale inventory revisions.
7. Check responsive layout, keyboard navigation, tab focus, the AI fullscreen view and the edge glow on a **real** model invocation.

The Cognizant MVP official seven interoperability checks are a separate acceptance gate. `validate:official` and `validate-partners` alone do not prove all seven. They must pass under HTTPS with live browser tests, injection, denial and budget cases.

### Demo stock-change scenario

Start servers with an admin token set (use a unique local value):

Windows PowerShell:
```powershell
$env:DEMO_ADMIN_TOKEN = "replace-with-a-long-random-value"
npm run dev
```

Then in another terminal with the **same** token:
```powershell
$env:DEMO_ADMIN_TOKEN = "replace-with-a-long-random-value"
npm run stock:demo
```

The fixture changes `SCR-PXL7A-01` stock from 0 to 3 in VoltParts, increments the published revision and writes a stock event. This is a test input for W3GENT's future watch feature; **the watchers are not part of Websites A and B**. Unset `DEMO_ADMIN_TOKEN` to disable the admin endpoint entirely.

### Data and privacy

- SQLite files are stored in `data/a.sqlite` and `data/b.sqlite` separately.
- The databases persist product stock, reservations, appointments, version counters, receipts and stock changes.
- Each site owns its records; write API requests from another origin are refused.
- Agent's LLM provider sees the visitor's requests and any website read data made available to the model. Explain this to visitors before they connect a provider.
- Contact details are collected in provider-controlled dialogs/windows. Agentic bridges send only permitted SKU, device/service, quantity/date data.
- The public part stock feed is `/api/public/availability.json`; it contains no personal records.
- Do not deploy the SQLite file as a public static asset. For hosting, provision a persistent Node instance or migrate the data layer to managed SQL.
- **Development environment only:** Cognizant's official runtime mirrors API-key profiles to a host cookie on loopback. Use different hostnames. Afterwards choose **Delete setup** and close the tab. Never put provider keys into these source files.

## HTTPS deployments

These are two independently hosted applications, not two routes on one origin. Before deploying:

1. Choose the public HTTPS origins, e.g. `https://parts.example.com` and `https://repair.example.com`.
2. Set `PUBLIC_A_ORIGIN` and `PUBLIC_B_ORIGIN` on the **source package before running** `node scripts/create-configs.mjs`. This writes matching peer URLs, manifests, allowed origins and bridge policies (the local source can be regenerated from the original ZIP if needed).
3. Run the official setup and validator again. Peer URLs must match the final origins exactly. Ensure each site's static files include `shared/` and `runtime/`.
4. Deploy each Node server with a durable writable database directory and its own HTTPS termination. Set `NODE_ENV=production`; secure application endpoints, rate limit sensitive operations, and add authentication before any real customers.
5. Test CORS on public metadata and frame permission on `bridge/action-bridge.html`, sandbox worker CSP and actual browser consent.

This is a demo implementation, not a production commerce or repair booking product. Authentication, request quotas, anti-abuse, email verification and audit retention must be added for real users.

## Repository structure

- `site-a/`, `site-b/`: standalone pages, business adapters, agent manifests and HOCON sources.
- `shared/`: professional floating AI UI shell, provider-controlled dialog UI and theme styles; this is **not** a custom runner.
- `server/data.mjs`: deterministic Node/SQLite business rules, no external dependencies.
- `server/serve.mjs`: independent sites and same-origin APIs.
- `scripts/create-configs.mjs`: canonical network configuration authoring, without editing official generated files.
- `scripts/setup-official.mjs`: pinned official repo checkout and network generation.
- `scripts/validate-official.mjs`, `scripts/validate-partners.mjs`: official tests (after setup).
- `tests/`: business, API, privacy and file-structure tests runnable offline.
- `docs/`: design decision and expected manual validation cases.

**Specs consulted:** https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website/ and https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md

## Runtime acceptance after installation

`npm run test:official` directly imports the copied, unmodified `runtime/kernel.js`, `runtime/actions.js` and `runtime/runner.js` and tests the network and action adapter contracts. It is **separate from the 30 offline tests** and cannot pass until `npm run setup:official` succeeds. See [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) for the precise unverified gates.
