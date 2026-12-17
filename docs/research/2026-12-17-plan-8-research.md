# Plan 8 research (17 Dec 2026)

Owner's working deadline: **23 Dec 2026**. The hackathon deadline is 11 Jan 2027, 16:00 UTC; judging runs 11–18 Jan, and sites must stay live until 25 Jan.

## 1. The official Stage 1 check is out, and W3GENT fails it today

Upstream PR #224, merged 16 Dec, adds `node conformance/check_site.mjs <url>`. Judges run it in batch on the **"Site URL"** column of the Devpost submissions; the "Try it out links" column is the fallback. It has two parts:

- **File check** (manifest, network, links, CORS, secrets):
  - W3GENT: 22/22 PASS.
  - VoltParts: 22/22 PASS.
  - Mendwell: 22/22 PASS.
- **Page check:** opens the URL in headless Chrome, finds the chat, and sends three turns (use a tool, finish the task, ask the partner). It then makes one real model request if `CONFORMANCE_OTARI_API_KEY` is set.
  - VoltParts and Mendwell: the page runs. The consent card shows for the irreversible actions (reserve, book) and for partner calls, and the check declined each one.
  - **W3GENT `https://w3gent.vercel.app/`: FAIL P1 `page.runs`.** The home page is the 3D landing, still on its loader at 91% after 15 s, and it has no chat. The check doesn't follow links.
  - **W3GENT `https://w3gent.vercel.app/app`: FAIL P1 `page.runs`.** The check finds the runtime's `#ns-input`, but the box sits in the closed Ask agent panel and stays hidden. The first-visit tutorial also covers the page; the check pressed "Skip tutorial". One visit of four did reach the model, so the result is flaky as well as failing.
  - The check reads `data-agent-check` marks (`input`, `send`, `start`, `key`, `key-save`). It also opens a hidden box through a button whose `aria-controls` names it.
- **Stage 1 is pass/fail. Fixing W3GENT's P1 is the top priority.**

## 2. Our runtime copy misses upstream fixes

Our pin is `d6d1591` (2 Dec). Upstream `main` is 268 commits ahead, at `295c757` (16 Dec). Issue #245 lists these fixes, which our copy lacks:

- **Security:** a visitor's API key could appear in a provider's error reply (`0d81292`, 13 Dec; issue #192).
- A failing partner is reported as a failed tool call (`f355a96`).
- Confirmation time no longer counts against the 90 s limit (`635ddf5`).
- Partner names that need URL encoding are found (`446cce4`).
- A parse error at a `}` inside an array (`f3ee9d0`).
- Limits are checked before the consent card (`a54a1bb`).
- Google `AQ.` keys are accepted (`d3ddbdc`).
- Each agent gets its own website actions (`892bcb8`).

Rebuilding a network after `892bcb8` cuts off callers on older runtimes ("Duplicate website tool"). Our only partners are our own two sites, so all three must be updated together.

## 3. What the organisers said (Devpost updates; office hour summary, 24 Nov)

- **Judges want usefulness.** "Show a problem agents solve that the plain site can't." The submission text is read first. Automated tools may pre-rank submissions, so the text must address each criterion by name.
- **Criteria:**
  - technological implementation;
  - design (a complete product, not a proof of concept);
  - potential impact (backed by what is demonstrated);
  - community contribution (tools shared);
  - quality of the idea.
- **Video:** under 2 minutes. It must show someone using the site and narrate the problem and what agents add; a voiceover tool is allowed.
- **Models:**
  - Bring-your-own-key is the expected model, and "judges will pay for their own LLM tokens". A site-hosted default router is allowed (discussion #191), so W3GENT's `publisher_funded` default is conformant.
  - Make the key field easy to find.
  - Work with small models.
  - Say which model size the site needs.
- **Office hour:** 17 Dec, 17:00 UTC (22:30 IST), on Zoom; the link is on the Devpost updates page. A good place to ask whether a site may give `/app` as its Site URL.
- **Gallery traffic:** about 6,850 participants. Upstream's `docs/agentic_websites.md` gained about 30 entries on 15–16 Dec alone. RepairLink, FixWorks, PartsLoop, Shop Around and Harbor Goods overlap VoltParts and Mendwell's demo theme.

## 4. Open upstream issues that touch us

- #63: the runtime doesn't always enforce the peer policy or report failed turns.
- #135: keyboard, focus and live-region gaps in `runtime/ui.js`, including the consent card. This affects our Ask panel's accessibility.
- #112: the Agents panel merges partner networks that share one host.

## 5. What this means for Plan 8 (by 23 Dec)

In order of risk to the result:

1. **Stage 1 PASS for W3GENT.**
   - Make the submitted page run its network for the official check: the Ask panel reachable through `aria-controls` and `data-agent-check` marks, and the tutorial never covering the chat.
   - Decide `/` versus `/app` as the Site URL.
   - Prove it with the official check, locally and on production, for all three sites.
2. **Re-pin the runtime to upstream `main`** (the security fix first), through `web/agent/patches/`. Rebuild W3GENT, VoltParts and Mendwell together, then run `check_partner` both ways and the official check again.
3. **Published negative suite** for W3GENT's guarantees, with refusal counts:
   - consent before contact;
   - the feed origin fixed by the provider;
   - locked outcomes;
   - no private fields reach partners;
   - SSRF guards.
4. **Endpoint alerts and a small load test** on `/mcp`, `/a2a`, `/api/v1/check` and the Worker.
5. **Submission pack:**
   - Devpost text answering each criterion;
   - judge walkthrough;
   - screenshots;
   - a 2-minute video script;
   - the line for `docs/agentic_websites.md` (owner sends the PR);
   - Otari feedback;
   - the `model_policy` proposal text.
6. **G5 and G6 evidence in `TRACK_H_STATUS.md`.** Deferred minors only where Plan 8 touches the same code.

**Owner-only, after 23 Dec if need be:**
- record the video;
- submit on Devpost;
- the real-phone push check;
- the NANDA registration;
- run the official check with your own Otari key (`CONFORMANCE_OTARI_API_KEY`).
