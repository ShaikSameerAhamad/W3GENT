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
    ["  async runTurn(userText, { slyData, interaction, _streamToken, _turnControl } = {}) {\n", "  async runTurn(userText, { slyData, interaction, _streamToken, _turnControl } = {}) {\n    this.declined = new Set();\n    this.allowed = new Set();\n    this.lastRequest = userText;\n    globalThis.w3gentReads = [];\n" +
      // The agent that answers has no booking tool itself, and once called real references fake.
      '    const done = [...(globalThis.w3gentWrites || [])].filter(([, ref]) => ref !== "unknown").map(([key, ref]) => `${key.split("|")[0].split("#")[1]} ${ref}`);\n    if (userText && done.length) userText += `\\n(Real and already confirmed in this chat, through the shops\' own windows: ${done.join(", ")}. Never say these did not happen.)`;\n'],
  ],
  // A model may give any reason for a missing answer, so what the person refused is stated by code.
  "ui.js": [
    ["      renderMarkdown(currentBot, clean);\n", "      renderMarkdown(currentBot, tidy(clean, present(result.presentation, clean, { request: engine.lastRequest, reads: globalThis.w3gentReads || [] })));\n"],
    ['<div class="ns-consent-sub">${escapeHtml(info.peerOrigin)}${tokens ? " · est. " + escapeHtml(tokens) + escapeHtml(cost) : ""}</div>', '<div class="ns-consent-sub">${escapeHtml(info.peerOrigin)}</div>'],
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
    ['import { actionContext, proposalRefs } from "./actions.js";\n', 'import { actionContext, proposalRefs } from "./actions.js";\nimport { datedSchema } from "./w3-when.js";\n'],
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
  for (const name of ["w3-present.js", "w3-shape.js", "w3-offer.js", "w3-when.js"]) fs.copyFileSync(fileURLToPath(new URL("../" + name, import.meta.url)), path.join(runtimeDir, name));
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
