# W3GENT — Hackathon Acceptance, Judge Experience, Demo & Submission

**Release:** Track H; public W3GENT agentic website, not the full SaaS. **Regulatory authority:** published official rules control. This document converts them into implementation and submission checks; it is not legal advice.

## A. Public scenario and demo data

Deploy three separate, visibly distinct HTTPS origins (and their own application state):

1. **W3GENT:** public site with agent manifest, network JSON, browser runtime, real browser-run coordinator and specialist, own grounded site actions, consent, graph, diagnostics, reusable component, persistent watches and notification/activity timeline.
2. **Workshop Provider A:** independent example agentic website exposing a small public catalog, available places and a narrowly authorized provider-origin reservation operation. Its backend persists actual available place counts and reservation receipts. Publisher/admin can change availability through an authenticated admin panel; a test-only reset endpoint is protected, never public writable.
3. **Events Provider B:** second independently hosted agentic website with public event facts and working peer agent composition, showing external network interoperability without per-provider W3GENT code edits. It may expose one public read action. Its state is real, not only a static text prompt.

Both providers have their own manifests, resolved networks, link policies, action metadata and applicable permissions. Host W3GENT and providers under distinct **origins** (host, scheme or port); production HTTPS required. Do not use only localhost, shared cookies or screenshots as proof.

A demonstration can be intentionally arranged with an initially sold-out workshop, then an owner-side release of one place. This is **legitimate staged test data and a genuine state transition**, not a fake LLM response. W3GENT detects availability through the source's authorized public condition read, sends one notification, opens the provider's page/window, requests explicit approval and obtains the provider's persisted reservation receipt. If the provider has no real booking service, label the action as a **demonstration reservation on a demo provider**, not a real-world paid booking.

## B. Hard acceptance matrix (HA-01–HA-18)

- **HA-01 — Public files:** W3GENT's manifest and resolved data-only network load from public HTTPS URLs, with valid name and network references; no placeholder values or API keys in files.
- **HA-02 — Browser execution:** DevTools/network trace plus deterministic runtime test proves internal agent delegation and grounded first-party `website_*` action execution in browser JavaScript; a hosted server agent is not falsely substituted.
- **HA-03 — First-party interaction:** An actual W3GENT agent queries real W3GENT network/capability records, then proposes a scoped change with explicit approval and visible state verification.
- **HA-04 — Independent peer:** A W3GENT browser agent loads Provider B's named network after consent and executes peer definition locally with permitted read capability; no partner receives caller BYOK, private context or history.
- **HA-05 — Import resilience:** Valid Provider A/B loads; CORS denial, bad manifest, wrong network name and denied consent produce distinct user-visible errors and no false success.
- **HA-06 — Graph fidelity:** Every rendered agent/connection is traceable to a declared or actually tested source; provenance clearly labeled, no invented runtime edges.
- **HA-07 — Diagnostics:** Show the origin, consent, start/end, tool call and real outcome; protect PII, tokens and prompts from logs; clear distinction between network validation and proven execution.
- **HA-08 — Reusable component:** A hosted link and a small embeddable component or isolated iframe display Provider A's approved current public data from a third page; it has no access to unauthorized state and respects revocation. (If embedding cannot be implemented safely, narrow H scope explicitly through an ADR and do not claim working embeds.)
- **HA-09 — Public watch:** Persist a watch on `available_seats > 0` for Provider A. A typed public source and cadence are recorded. No private endpoint scanning.
- **HA-10 — Closed-tab test:** Close W3GENT browser tab; release one demo place at provider origin; a hosted worker sees real state change and creates a single notification.
- **HA-11 — Dedup/restart:** Repeated polls and a worker restart do not create duplicate alerts for the same condition transition; stale source timestamp is visible.
- **HA-12 — Safe action:** User follows notification, sees the provider and current availability, explicitly approves the action on the provider's origin; cancel leaves DB unchanged, success returns real provider-issued receipt; no blind retry when outcome is unknown.
- **HA-13 — Cross-pillar UX:** Same provider/capability ID remains consistent across import, graph, reusable component, watch and activity. Full story in a clean browser without unexplained manual setup.
- **HA-14 — Security:** Reject unauthorized origin, bad schema, disallowed tool, malicious URL/SSRF attempt, private-context leak, role bypass and unconfirmed sensitive write. Use scripted models for negative tests; provider key never leaves allowed boundary.
- **HA-15 — Historical spec:** Identify repo revision applicable on Nov 11/12 start, archive source and pin SHA; verify against that original required profile, and test compatible newer extensions independently. **Profile 0.2 (6 Nov 2026) is the verified historical candidate; recheck repo history and any Devpost clarification before final lock.**
- **HA-16 — Judge access:** Public website is free to evaluate, runs consistently in a current browser; a clean-browser judge can use it **without purchasing or supplying a private API key**; any public inference path is safely quota-protected. Open-source repo, README, testing instructions, uptime checks.
- **HA-17 — Submission completeness:** Public project URL, text feature description, public YouTube entrant-narrated video **under 2 minutes**, screenshots, verified rights/licenses and any optional community tools links. All representations match running code.
- **HA-18 — Stable judged state:** Final deployed version survives repeated tests and stays live, accessible and free through **18 January 2027, 17:00 Pacific** (official stated end of judging); release tagged, rollback documented.

## C. Judge quick-start (target experience)

The public W3GENT landing screen includes **Try the live demo** and a concise line: “Connect agentic websites, verify their interactions, reuse approved capabilities and follow public changes through to an authorized action.” The judge can open a preloaded demo workspace (with real provider URLs and public data), inspect a live peer diagnostic, view the capability embed, create/inspect a watch and use a safe provider-side action. No account or API-key purchase. If user sign-in is required for persistence, provide a safe, limited guest/demo workspace and enforce isolation and quotas.

Make the application usable even if the judge does not trigger the full wait-for-notification flow: a **legitimate previous real match**, timestamp and receipt may be displayed from persisted history, with a button to reproduce the scenario on live demo providers. Historical events should be labeled as past, not presented as happening live now.

## D. Video plan: 110–115 seconds, user-narrated

| Time | Show in actual running browser | Message |
|---|---|---|
| 0–10 sec | W3GENT homepage and short problem statement | “Today, agentic websites are hard to connect, verify and reuse.” |
| 10–25 sec | Public manifest/network, W3GENT's actual first-party browser agent calls real site action | “W3GENT is an open agentic website itself.” |
| 25–45 sec | Import two independent website networks, show consent, graph, live peer test & trace | “Connect and verify interoperable agents.” |
| 45–65 sec | Publish/open capability embed on third page with real provider data | “Reuse an owner's approved capability.” |
| 65–88 sec | Watch with source timestamp; provider admin changes state; new match shows | “Subscribe to public conditions—even after the tab closes.” |
| 88–105 sec | User confirms provider-origin operation; actual stored receipt | “The owner controls execution; users approve.” |
| 105–115 sec | Activity timeline, open-source URL, W3GENT tagline | “One engine for connecting, reusing and acting across the Agentic Web.” |

**Video integrity:** Real browser recording and your own narration. Edit for pacing, but don't composite false success states, fabricated traces, fake backend writes, or claim live actions that were simulated. No unlicensed music or trademarks. Upload as **public** on YouTube before deadline; judges need not watch beyond two minutes. Keep video <120s, not exactly 120s.

## E. Official submission checklist

1. Register/confirm eligibility on Devpost. Source of truth: https://cognizant-agenticweb.devpost.com/rules .
2. Check the official submission period: **11 Jan 2027, 08:00 Pacific = 16:00 UTC = 21:30 IST**; submit earlier. Verify deadline again near upload.
3. Public W3GENT HTTPS URL, conforming public network JSON and browser runtime and interaction UI.
4. Public original source repository and reproducible README/attributions; don't expose credentials. Open-source code attribution and third-party licensing terms must be reviewed.
5. Functional, concise English project description: problem → user journey → technical differentiation → how to test → links → limitations; don't claim Track P functionality as implemented.
6. Under-two-minute public YouTube video: actual site running in browser, **entrant's explanation**, no unlicensed materials.
7. One or more actual screenshots of deployed app showing real experience.
8. Judge-access instructions (anonymous/guest demo, clean-browser inference path, demo provider URLs, expected behavior, rate-limit note). Free/unrestricted evaluation through judging end.
9. If building community tools/SDKs, link only what actually exists and is publicly available; optional but useful for impact.
10. If claiming novelty, contrast real new work against official examples and toolchains. Don't relabel Cognizant's existing bridge as original research.
11. Screenshots, video, description, URL and source must describe the **same tagged release**.
12. Freeze submission artifact after the official deadline; preserve uptime through judging. Respect Devpost changes policy.

## F. Scoring evidence alignment (official criteria equal weight, no promises)

| Judging criterion | Judge-visible proof |
|---|---|
| Technological Implementation | Pinned spec conformance; browser-run W3GENT agents; consented peer networks; real provider-origin action; durable watch; negative tests and trace |
| Design | One coherent story; clean graph, good permissions UI, clear error states; accessible and mobile-friendly core flow |
| Potential Impact | Generic reusable open-source component and provider integration instructions; solves developer's hard cross-origin workflows; real use outside a static demo |
| Quality of Idea | Meaningful connection from discover/test to reuse/watch/action, without centralized platform lock-in or scraping private websites |

The judges may make decisions from video/text/images without personally running the site. Make the first 20 seconds and project description independently understandable. Stage 1 conformance is pass/fail; strong Stage 2 design cannot rescue a nonconforming website.

## Official sources

- Rules, submission, judging, testing: https://cognizant-agenticweb.devpost.com/rules
- Overview and deadline: https://cognizant-agenticweb.devpost.com/
- Archived historical spec candidate: https://github.com/cognizant-ai-labs/agentic-web/blob/fd872b9221aeb8ff762b75a5badbf84b23c133cc/docs/worldwide_agentic_web_mvp_spec.md
- Current skills, source and examples: https://github.com/cognizant-ai-labs/agentic-web
