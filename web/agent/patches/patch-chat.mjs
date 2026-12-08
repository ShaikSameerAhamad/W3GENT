// Build step: checked edits to the pinned runtime for W3GENT's own chat. One action is not done twice in a
// chat, a "Decline" is not asked again in the same turn or called a timeout, and a partner's receipt is
// announced to the page so it can be kept. Each edit throws if its needle is missing.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const EDITS = {
  // The free model's own way of writing UI is translated before the runtime judges it.
  "cruse.js": [
    // The drawing instructions go only to the front agent: the others spent whole model calls on them.
    [
      '  if (!ctx.network.config?.cruse && !spec?.instructions?.includes("GENERATIVE UI (CRUSE)")) return "";\n',
      '  if (!ctx.network.config?.cruse && !spec?.instructions?.includes("GENERATIVE UI (CRUSE)")) return "";\n  if (!(ctx.isTop && agentName === ctx.frontMan)) return "";\n',
    ],
    ["export function normalizePresentation(", 'import { shape } from "./w3-shape.js";\n\nexport function normalizePresentation('],
    ['    const c = object(candidate) ? { ...candidate, kind: candidate.kind || (candidate.schema ? "form" : "info") } : null;\n', '    const given = shape(candidate);\n    const c = object(given) ? { ...given, kind: given.kind || (given.schema ? "form" : "info") } : null;\n'],
  ],
  "actions.js": [
    // "tomorrow" becomes the real day before any site is called.
    ["const badKeys = new Set([", 'import { resolveDates } from "./w3-when.js";\n\nconst badKeys = new Set(['],
    ["      const { entry, args } = plan[i];\n", "      const { entry } = plan[i];\n      const args = resolveDates(plan[i].args);\n"],
    [
      "      const requestId = `${invocationId}:${i}`;\n",
      "      const requestId = `${invocationId}:${i}`;\n" +
        '      const writeKey = entry.effect === "read" ? null : `${entry.ref}|${JSON.stringify(Object.entries({ quantity: entry.inputSchema?.properties?.quantity ? 1 : undefined, ...args }).filter(([k, v]) => k !== "requested_from" && v !== undefined).sort())}`;\n' +
        "      const prior = writeKey && (globalThis.w3gentWrites ||= new Map()).get(writeKey);\n" +
        "      if (prior) {\n" +
        '        const message = prior === "unknown" ? "This was already tried in this chat and its outcome is unknown. It was NOT tried again. Tell the person to check with the site." : `Already done in this chat, reference ${prior}. It was NOT done again. Tell the person that reference; a new chat is needed to do it twice.`;\n' +
        '        receipts.push({ action: entry.ref, requestId, status: "not_repeated", message, result: message });\n' +
        "        continue;\n" +
        "      }\n",
    ],
    [
      '        receipts.push({ action: entry.ref, requestId, status: "succeeded", result });\n',
      '        receipts.push({ action: entry.ref, requestId, status: "succeeded", result });\n' +
        // What the site returned this turn, for pickers built from real data.
        '        if (entry.effect === "read") (globalThis.w3gentReads ||= []).push({ action: entry.name, result });\n' +
        '        if (writeKey && result?.outcome === "unknown") globalThis.w3gentWrites.set(writeKey, "unknown");\n' +
        "        else if (writeKey && result?.reference && result.ok !== false) {\n" +
        "          globalThis.w3gentWrites.set(writeKey, result.reference);\n" +
        '          globalThis.dispatchEvent?.(new CustomEvent("w3gent:receipt", { detail: { origin: new URL(entry.base).origin, action: entry.name, result } }));\n' +
        "        }\n",
    ],
    [
      '        receipts.push({ action: entry.ref, requestId, status: "unknown", error: String(error.message || error) });\n',
      '        if (writeKey) globalThis.w3gentWrites.set(writeKey, "unknown");\n' +
        '        receipts.push({ action: entry.ref, requestId, status: "unknown", error: String(error.message || error) });\n',
    ],
  ],
  "engine.js": [
    ["  resetHistory() {\n", "  resetHistory() {\n    globalThis.w3gentWrites?.clear();\n    this.declined?.clear();\n"],
    ["  async requestConsent(info) {\n    const decide = async () => {\n", '  async requestConsent(info) {\n    const decide = async () => {\n      if (this.declined?.has(info.peerOrigin)) return "decline";\n'],
    ['      return decision || "allow";\n', '      if (decision === "decline") (this.declined ||= new Set()).add(info.peerOrigin);\n      else (this.allowed ||= new Set()).add(info.peerOrigin);\n      return decision || "allow";\n'],
    // A chosen site's card shows the whole request each time: no "Always allow" is kept for it.
    ['      if (this.consent.get(info.peerOrigin) === "always") return "allow";\n', '      if (!info.full && this.consent.get(info.peerOrigin) === "always") return "allow";\n'],
    ['      if (decision === "always") { this.consent.set(info.peerOrigin, "always"); return "allow"; }\n', '      if (decision === "always") { if (!info.full) this.consent.set(info.peerOrigin, "always"); return "allow"; }\n'],
    ['import { runAgent } from "./runner.js";\n','import { runAgent } from "./runner.js";\nimport { chatSites } from "./w3-sites.js";\n'],
    // The sites chosen for the chat may be contacted (each still after consent); one switched off may not.
    ["  async runTurn(userText, { slyData, interaction, _streamToken, _turnControl } = {}) {\n", "  async runTurn(userText, { slyData, interaction, _streamToken, _turnControl } = {}) {\n" +
      "    for (const o of this.chatPeers || []) this.runtimeAllowedPeers.delete(o);\n" +
      "    this.chatPeers = chatSites().map((s) => new URL(s.url).origin).filter((o) => !this.runtimeAllowedPeers.has(o));\n" +
      "    for (const o of this.chatPeers) this.runtimeAllowedPeers.add(o);\n" +
      "    this.declined = new Set();\n    this.allowed = new Set();\n    this.lastRequest = userText;\n    globalThis.w3gentReads = [];\n" +
      // The agent that answers has no booking tool itself, and once called real references fake.
      '    const done = [...(globalThis.w3gentWrites || [])].filter(([, ref]) => ref !== "unknown").map(([key, ref]) => `${key.split("|")[0].split("#")[1]} ${ref}`);\n    if (userText && done.length) userText += `\\n(Real and already confirmed in this chat, through the shops\' own windows: ${done.join(", ")}. Never say these did not happen.)`;\n'],
  ],
  // A model may give any reason for a missing answer, so what the person refused is stated by code.
  "ui.js": [
    ["      renderMarkdown(currentBot, clean);\n", "      renderMarkdown(currentBot, tidy(clean, present(result.presentation, clean, { request: engine.lastRequest, reads: globalThis.w3gentReads || [] })));\n"],
    ['<div class="ns-consent-sub">${escapeHtml(info.peerOrigin)}${tokens ? " · est. " + escapeHtml(tokens) + escapeHtml(cost) : ""}</div>', '<div class="ns-consent-sub">${escapeHtml(info.peerOrigin)}</div>'],
    ["escapeHtml(info.requestText.slice(0, 140))", "escapeHtml(info.full ? info.requestText : info.requestText.slice(0, 140))"],
    ['        `<button data-d="always">Always allow</button>` +\n', '        (info.full ? "" : `<button data-d="always">Always allow</button>`) +\n'],
    ["import { reviewActions, setActionWindowPrompt } from \"./action-transport.js\";\n", "import { reviewActions, setActionWindowPrompt } from \"./action-transport.js\";\nimport { present, tidy } from \"./w3-present.js\";\n"],
    ["      renderPresentation(msgs, result.presentation, runUserTurn, result.turnId);\n", "      renderPresentation(msgs, present(result.presentation, clean, { request: engine.lastRequest, reads: globalThis.w3gentReads || [] }), runUserTurn, result.turnId);\n"],
    [
      "      const clean = visibleText(result.text);\n",
      "      const refused = [...(engine.declined || [])];\n" +
        '      const note = refused.length ? `You did not allow ${refused.join(" or ")}, so it was not contacted.` : "";\n' +
        "      const clean = !note ? visibleText(result.text) : engine.allowed?.size ? `${visibleText(result.text)}\\n\\n${note}` : `${note} Ask again and choose Allow if you want its answer.`;\n",
    ],
  ],
  "runner.js": [
    // A tool that takes a date is told today's, and no one else is.
    ['import { actionContext, proposalRefs } from "./actions.js";\n', 'import { actionContext, proposalRefs } from "./actions.js";\nimport { datedSchema } from "./w3-when.js";\nimport { chatSites, isChatSite } from "./w3-sites.js";\n'],
    // Sites the person chose for the chat are partner tools of W3GENT's network specialist, and of no
    // other agent. A name already taken (ours, another chosen site's, or one W3GENT's own website_ and
    // render_cruse tools use) gets the site's host, then a number, added within the 60-character limit.
    [
      "  // Publisher opt-in: expose selected website actions as model tools. websiteToolRefusal\n",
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
        "  // Publisher opt-in: expose selected website actions as model tools. websiteToolRefusal\n",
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
    // A chosen site's change is confirmed on W3GENT's page first, then in that site's own window.
    [
      '    const confirm = registered.effect === "irreversible" && ctx.isTop\n      ? ctx.confirmWebsiteActions : async () => true;\n',
      '    const confirm = (registered.effect === "irreversible" && ctx.isTop) || (!ctx.isTop && registered.effect !== "read" && isChatSite(ctx.baseOrigin))\n      ? ctx.confirmWebsiteActions : async () => true;\n',
    ],
    ["toolSchemas.push(schemaFor(name, { description: action.description, parameters: action.inputSchema }));\n", "toolSchemas.push(schemaFor(name, { description: action.description, parameters: datedSchema(action.inputSchema) }));\n"],
    // Only the agent that talks to the person may draw UI.
    ["  if (network.config?.cruse) {\n", "  if (network.config?.cruse && ctx.isTop && spec.name === ctx.frontMan) {\n"],
    [
      "return `The user declined to contact ${host}. Proceed without it and note that to the user.`;",
      "return `The user pressed Decline, so ${host} was not contacted. Say plainly that you did not contact it because they did not allow it. It is not a timeout or an error. Do not ask or try again.`;",
    ],
    // W3GENT's front agent only hands over. With the workspace tools it searched for the shops itself,
    // never reached the specialist that talks to them, and called them missing.
    ["    if (websiteToolRefusal(ctx, action)) continue;\n", '    if (websiteToolRefusal(ctx, action) || (ctx.isTop && spec.name === "front_coordinator")) continue;\n'],
  ],
};

export function applyChat(runtimeDir) {
  for (const name of ["w3-present.js", "w3-shape.js", "w3-offer.js", "w3-when.js", "w3-sites.js"]) fs.copyFileSync(fileURLToPath(new URL("../" + name, import.meta.url)), path.join(runtimeDir, name));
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
