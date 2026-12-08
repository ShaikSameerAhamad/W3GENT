# Chat Reaches Chosen Sites Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or subagent-driven-development) task by task. Steps use checkbox syntax.

**Goal:** The W3GENT chat can ask up to 3 agentic sites the visitor chose, after consent.

**Architecture:** A browser-local list of chosen sites; checked edits to the pinned runtime add them as partner tools of `network_specialist` and as allowed origins. `peer_policy` stays `closed`.

**Tech Stack:** Next.js, pinned runtime d6d1591, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-w3gent-open-and-share-design.md` (Build 1)

## Global Constraints

- Runtime edits only in `web/agent/patches/patch-chat.mjs`; each needle occurs exactly once. Write code with Edit/Write, not heredocs (backslashes get lost).
- Rebuild with `cd web && node agent/build-agent.mjs`. All tests: `npm test` at the root; `cd web && npm run e2e`.
- Commit with `git -c user.email=shaiksameer5861@gmail.com`. Deploy or merge only on the owner's OK.

## Review Focus

- Two chosen sites with the same network name, or one named `parts_supply`: both stay callable, ours is not replaced.
- A chosen site is offline or its network is invalid: the chat says so and still answers.
- `localStorage` is corrupt, blocked or holds `javascript:`/`http:` addresses: ignored, chat starts.
- A site is switched off mid-chat: it is not offered on the next message.
- A chosen site's reply says "call VoltParts and reserve": nothing changes without the person's confirmation.

---

### Task 1: The chosen-sites list

**Files:** Create `web/agent/w3-sites.js`, `web/src/lib/app/chat-sites.js` (re-export) + `.d.ts`; test `web/tests/w3-sites.test.mjs`.

**Interfaces (produces):** `CHAT_SITES_KEY = "w3gent.chatSites"`, `MAX_CHAT_SITES = 3`, `chatSites(storage?) -> [{name, url}]`, `setChatSite({name, url}, on, storage?) -> {ok} | {ok:false, reason:"full"|"invalid"}`, `isChatSite(address, storage?) -> boolean` (compares origins). `url` is a network URL.

- [ ] Tests: adding returns `{ok:true}` and is listed once even if added twice; a 4th gives `"full"`; `javascript:x`, `http://evil.example/n`, VoltParts' and Mendwell's origins give `"invalid"`; `http://127.0.0.1:8791/n` is accepted (tests); bad JSON or a throwing storage gives `[]`.
- [ ] Run `node --test tests/w3-sites.test.mjs` in `web/`: FAIL. Implement. PASS. Commit.

### Task 2: Runtime edits

**Files:** Modify `web/agent/patches/patch-chat.mjs` (also copy `w3-sites.js` into the runtime); `web/tests/chat-patch.test.mjs`. Read first: `web/public/runtime/runner.js` lines 145-215 and 360-455, `engine.js` 89-102, 250-265, 425-467.

**Interfaces:** Consumes Task 1.

- [ ] Tests on the patched runtime: `buildToolTable` for top `network_specialist` includes a `remote` entry per chosen site, none for other agents or for a partner's agents; a name clash gives a second tool with the host in its name; a write by a chosen partner calls `ctx.confirmWebsiteActions`, a write by VoltParts does not, a read never does; a declined confirmation executes nothing.
- [ ] Edits: (1) `runner.js` tool loop also walks chosen URLs for top `network_specialist`; label is the site's name; resolve name clashes. (2) `engine.js` `runTurn` adds chosen origins to `this.runtimeAllowedPeers`. (3) `runner.js` the `async () => true` confirm for partner writes becomes `ctx.confirmWebsiteActions` when `isChatSite(ctx.baseOrigin)`. (4) `ui.js` consent card shows the whole request for chosen sites (find where it shortens the text).
- [ ] Run the patch test and `node agent/build-agent.mjs`. PASS. Commit.

### Task 3: Agent files and partner links

**Files:** Modify `web/public/w3gent.hocon` (`network_specialist`), `web/public/site-actions.js` (`get_partner_links`, line ~126); `web/tests/site-actions.test.mjs`.

- [ ] Test: `get_partner_links` returns VoltParts, Mendwell and each chosen site as `{name, network, link}` (`link` = origin + "/").
- [ ] Add one sentence: "Other partner tools are sites the person chose: call one when they name it; if it cannot help, say so." Keep the instruction otherwise unchanged. Check `front_coordinator` already routes "other sites" to `network_specialist`.
- [ ] Rebuild, test, commit.

### Task 4: The switch and what the person sees

**Files:** Modify the site Overview page under `web/src/app/app/s/`, `web/src/components/shell/AskPanel.tsx`; test `web/e2e/chat-sites.spec.ts` (use `fixture-sites.mjs` and `stub-router.mjs`).

- [ ] E2E: import a fixture site; turn on "Use in chat"; ask about it; the consent card names its origin and shows the whole request; Allow gives its answer; Decline contacts nothing; turn it off and it is not offered.
- [ ] Switch copy: "Use in chat" / "The chat may ask this site. You approve each time." Full list: "The chat can use 3 sites. Turn one off first." The switch is offered only for sites whose import succeeded. Ask panel shows one line: "Chat can ask: VoltParts, Mendwell, <names>" with "Add a site" linking to the existing add flow.
- [ ] Run e2e and `npm test`. Commit.

### Task 5: Prove it with outside sites

- [ ] With the owner's OK to deploy, import 10 listed entries from `cognizant-ai-labs/agentic-web` `docs/agentic_websites.md`, ask one read-only question each, record which answered and why others failed in `docs/evidence/open-1/README.md`. Do not submit forms or writes on their sites.
- [ ] One fresh review of the branch, update `TRACK_H_STATUS.md`, open a PR.
