// Build step: checked edits to the pinned runtime for W3GENT's own chat. The fixes any site can use (no
// repeated write, a Decline stays declined and is told truthfully, loose UI repaired, dates resolved, a
// partner's write confirmed on the caller's page) come from community/runtime-fixes, applied first. The
// edits below are W3GENT's own and are made on the text those fixes leave. Each throws if its needle is
// missing or repeated.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyFixes } from "../runtime-fixes/apply.mjs";
import { IST_OFFSET } from "../w3-when.js";

export const EDITS = {
  "cruse.js": [
    // The drawing instructions go only to the front agent: the others spent whole model calls on them.
    [
      '  if (!ctx.network.config?.cruse && !spec?.instructions?.includes("GENERATIVE UI (CRUSE)")) return "";\n',
      '  if (!ctx.network.config?.cruse && !spec?.instructions?.includes("GENERATIVE UI (CRUSE)")) return "";\n  if (!(ctx.isTop && agentName === ctx.frontMan)) return "";\n',
    ],
  ],
  "actions.js": [
    // What the site returned this turn, for pickers built from real data.
    [
      '        receipts.push({ action: entry.ref, requestId, status: "succeeded", result, ...(written ? { slyData: written } : {}) });\n',
      '        receipts.push({ action: entry.ref, requestId, status: "succeeded", result, ...(written ? { slyData: written } : {}) });\n' +
        '        if (entry.effect === "read") (globalThis.w3gentReads ||= []).push({ action: entry.name, result });\n',
    ],
    // A partner's receipt is announced to the page so it can be kept.
    [
      "          globalThis.runtimeFixesWrites.set(writeKey, result.reference);\n",
      "          globalThis.runtimeFixesWrites.set(writeKey, result.reference);\n" +
        '          globalThis.dispatchEvent?.(new CustomEvent("w3gent:receipt", { detail: { origin: new URL(entry.base).origin, action: entry.name, result } }));\n',
    ],
  ],
  "engine.js": [
    // A chosen site's card shows the whole request each time: no "Always allow" is kept for it.
    ['      if (this.consent.get(info.peerOrigin) === "always") return "allow";\n', '      if (!info.full && this.consent.get(info.peerOrigin) === "always") return "allow";\n'],
    ['      if (decision === "always") { this.consent.set(info.peerOrigin, "always"); return "allow"; }\n', '      if (decision === "always") { if (!info.full) this.consent.set(info.peerOrigin, "always"); return "allow"; }\n'],
    ['import { DeadlineClock, runAgent, toolFailure } from "./runner.js";\n', 'import { DeadlineClock, runAgent, toolFailure } from "./runner.js";\nimport { chatSites } from "./w3-sites.js";\n'],
    // The sites chosen for the chat may be contacted (each still after consent); one switched off may not.
    ["  async runTurn(userText, { slyData, interaction, _streamToken, _turnControl } = {}) {\n", "  async runTurn(userText, { slyData, interaction, _streamToken, _turnControl } = {}) {\n" +
      "    for (const o of this.chatPeers || []) this.runtimeAllowedPeers.delete(o);\n" +
      "    this.chatPeers = chatSites().map((s) => new URL(s.url).origin).filter((o) => !this.runtimeAllowedPeers.has(o));\n" +
      "    for (const o of this.chatPeers) this.runtimeAllowedPeers.add(o);\n" +
      "    this.lastRequest = userText;\n    globalThis.w3gentReads = [];\n" +
      // The agent that answers has no booking tool itself, and once called real references fake.
      '    const done = [...(globalThis.runtimeFixesWrites || [])].filter(([, ref]) => ref !== "unknown").map(([key, ref]) => `${key.split("|")[0].split("#")[1]} ${ref}`);\n    if (userText && done.length) userText += `\\n(Real and already confirmed in this chat, through the shops\' own windows: ${done.join(", ")}. Never say these did not happen.)`;\n'],
  ],
  // A model may give any reason for a missing answer, so what the person refused is stated by code.
  "ui.js": [
    // Plan 8: the official Stage 1 check finds the chat by these marks (agentic-web conformance/how_it_works.md).
    ['<input id="ns-input" class="ns-input" ', '<input id="ns-input" data-agent-check="input" class="ns-input" '],
    ['<button id="ns-send" class="ns-send">', '<button id="ns-send" data-agent-check="send" class="ns-send">'],
    ["      renderMarkdown(currentBot, clean);\n", "      renderMarkdown(currentBot, tidy(clean, present(result.presentation, clean, { request: engine.lastRequest, reads: globalThis.w3gentReads || [] })));\n"],
    ['<div class="ns-consent-sub">${escapeHtml(info.peerOrigin)}${tokens ? " · est. " + escapeHtml(tokens) + escapeHtml(cost) : ""}</div>', '<div class="ns-consent-sub">${escapeHtml(info.peerOrigin)}</div>'],
    ["escapeHtml(info.requestText.slice(0, 140))", "escapeHtml(info.full ? info.requestText : info.requestText.slice(0, 140))"],
    ['        `<button data-d="always">Always allow</button>` +\n', '        (info.full ? "" : `<button data-d="always">Always allow</button>`) +\n'],
    ["import { reviewActions, setActionWindowPrompt } from \"./action-transport.js\";\n", "import { reviewActions, setActionWindowPrompt } from \"./action-transport.js\";\nimport { present, tidy } from \"./w3-present.js\";\nimport { review } from \"./w3-review.js\";\n"],
    // W3GENT's own plain-words card, not the raw review box (owner's test 6, 21 Dec 2026).
    ["  engine.onActionConfirm = items => reviewActions(items);\n", "  engine.onActionConfirm = items => review(items);\n"],
    ["      renderPresentation(msgs, result.presentation, runUserTurn, result.turnId);\n", "      renderPresentation(msgs, present(result.presentation, clean, { request: engine.lastRequest, reads: globalThis.w3gentReads || [] }), runUserTurn, result.turnId);\n"],
    [
      "      const clean = visibleText(result.text);\n",
      "      const refused = [...(engine.declined || [])];\n" +
        '      const note = refused.length ? `You did not allow ${refused.join(" or ")}, so it was not contacted.` : "";\n' +
        "      const clean = !note ? visibleText(result.text) : engine.allowed?.size ? `${visibleText(result.text)}\\n\\n${note}` : `${note} Ask again and choose Allow if you want its answer.`;\n",
    ],
  ],
  "runner.js": [
    ['import { actionContext, pickSlyData, proposalRefs } from "./actions.js";\n', 'import { actionContext, pickSlyData, proposalRefs } from "./actions.js";\nimport { chatSites, isChatSite } from "./w3-sites.js";\n'],
    // Sites the person chose for the chat are partner tools of W3GENT's network specialist, and of no
    // other agent. A name already taken (ours, another chosen site's, or one W3GENT's own website_ and
    // render_cruse tools use) gets the site's host, then a number, added within the 60-character limit.
    [
      "  // A network file built before toolbox agents names none. Each of its agents then gets\n",
      '  if (ctx.isTop && spec.name === "network_specialist") {\n' +
        '    const taken = (n) => toolByName.has(n) || n.startsWith("website_") || n === "render_cruse";\n' +
        "    for (const site of chatSites()) {\n" +
        "      if (remoteIsInChain(site.url, ctx.baseOrigin, chain)) continue;\n" +
        "      const host = new URL(site.url).hostname;\n" +
        "      const raw = safeName(parseExternalAgent(site.url, ctx.baseOrigin).agentName);\n" +
        '      const base = /^website_|^render_cruse$/.test(raw) ? safeName("site_" + raw) : raw;\n' +
        "      const fit = (suffix) => safeName(`${base.slice(0, Math.max(0, 59 - suffix.length))}_${suffix}`);\n" +
        "      let name = base;\n" +
        "      for (let i = 2; taken(name); i++) name = i === 2 ? fit(safeName(host)) : fit(String(i));\n" +
        '      toolByName.set(name, { kind: "remote", url: site.url, label: site.name, chosen: true });\n' +
        "      toolSchemas.push(schemaFor(name, { description: `Hand off to ${site.name} (${host}), a site the person chose. Provide a natural-language request.` }));\n" +
        "    }\n" +
        "  }\n" +
        "  // A network file built before toolbox agents names none. Each of its agents then gets\n",
    ],
    // The front agent hands over to the network specialist only if it knows the chosen sites are there,
    // so their names are added to that agent's description by code, not written into a prompt.
    [
      "      toolSchemas.push(schemaFor(name, c.spec.function));\n",
      '      const chosenNames = ctx.isTop && c.ref === "network_specialist" ? chatSites().map((s) => s.name) : [];\n' +
        "      toolSchemas.push(schemaFor(name, chosenNames.length ? { ...c.spec.function, description: `${c.spec.function?.description || \"\"} It can also ask the sites the person chose: ${chosenNames.join(\", \")}.` } : c.spec.function));\n",
    ],
    // The consent card shows a chosen site the whole request: an earlier reply could have steered it.
    ['kind: "network", peerLabel: entry.label || host, peerOrigin: host, requestText, est,', 'kind: "network", peerLabel: entry.label || host, peerOrigin: host, requestText, est, full: entry.chosen === true,'],
    // W3GENT's own writes keep their own windows; of partner writes, a chosen site's is confirmed on
    // W3GENT's page first. VoltParts and Mendwell confirm in their own window, which W3GENT opens.
    ['    const confirm = registered.effect !== "read" && ctx.isTop\n', '    const confirm = (registered.effect === "irreversible" && ctx.isTop) || (!ctx.isTop && registered.effect !== "read" && isChatSite(ctx.baseOrigin))\n'],
    // Only the agent that talks to the person may draw UI.
    ["  if (network.config?.cruse) {\n", "  if (network.config?.cruse && ctx.isTop && spec.name === ctx.frontMan) {\n"],
    // W3GENT's front agent only hands over. With the workspace tools it searched for the shops itself,
    // never reached the specialist that talks to them, and called them missing.
    ["    if (websiteToolRefusal(ctx, action)) continue;\n", '    if (websiteToolRefusal(ctx, action) || (ctx.isTop && spec.name === "front_coordinator")) continue;\n'],
  ],
};

export function applyChat(runtimeDir) {
  applyFixes(runtimeDir, { utcOffsetMinutes: IST_OFFSET });
  for (const name of ["w3-present.js", "w3-offer.js", "w3-sites.js", "w3-review.js"]) fs.copyFileSync(fileURLToPath(new URL("../" + name, import.meta.url)), path.join(runtimeDir, name));
  for (const [name, edits] of Object.entries(EDITS)) {
    const file = path.join(runtimeDir, name);
    let text = fs.readFileSync(file, "utf8");
    for (const [needle, replacement] of edits) {
      if (text.split(needle).length !== 2) throw Error(`Chat hook missing or repeated in ${name}: ${needle.slice(0, 60)}`);
      text = text.replace(needle, () => replacement);
    }
    fs.writeFileSync(file, text);
    const check = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (check.status !== 0) throw Error("Syntax check " + file + ": " + check.stderr);
  }
}
