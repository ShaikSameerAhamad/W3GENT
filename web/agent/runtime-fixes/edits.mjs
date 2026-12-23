// Checked edits to the official agentic-web runtime (skills/agentify-website/runtime) at the commit
// named in README.md. Each needle must occur exactly once; apply.mjs refuses the whole set otherwise.
// Nothing here knows any site, shop or picker.
import { OTARI_SIGN_IN } from "./otari-sign-in.mjs";
import { VISITOR_TIME } from "./visitor-time.mjs";

export const MODULES = { "when.js": "fix-when.js", "shape.js": "fix-shape.js" };

export const EDITS = {
  // A small model often writes UI in another common shape; it is translated before the runtime judges it.
  "cruse.js": [
    ["export function normalizePresentation(", 'import { shape } from "./fix-shape.js";\n\nexport function normalizePresentation('],
    ['    const c = object(candidate) ? { ...candidate, kind: candidate.kind || (candidate.schema ? "form" : "info") } : null;\n', '    const given = shape(candidate);\n    const c = object(given) ? { ...given, kind: given.kind || (given.schema ? "form" : "info") } : null;\n'],
  ],
  "actions.js": [
    // "tomorrow" becomes the real day before any site is called.
    ["const badKeys = new Set([", 'import { resolveDates } from "./fix-when.js";\n\nconst badKeys = new Set(['],
    ["      const { entry, args } = plan[i];\n", "      const { entry } = plan[i];\n      const args = resolveDates(plan[i].args);\n"],
    // A write done once in this chat is not done again with the same arguments (a missing quantity counts
    // as 1). One whose outcome is unknown is not retried either. "New chat" forgets them.
    [
      "      const requestId = `${invocationId}:${i}`;\n",
      "      const requestId = `${invocationId}:${i}`;\n" +
        '      const writeKey = entry.effect === "read" ? null : `${entry.ref}|${JSON.stringify(Object.entries({ quantity: entry.inputSchema?.properties?.quantity ? 1 : undefined, ...args }).filter(([k, v]) => k !== "requested_from" && v !== undefined).sort())}`;\n' +
        "      const prior = writeKey && (globalThis.runtimeFixesWrites ||= new Map()).get(writeKey);\n" +
        "      if (prior) {\n" +
        '        const message = prior === "unknown" ? "This was already tried in this chat and its outcome is unknown. It was NOT tried again. Tell the person to check with the site." : `Already done in this chat, reference ${prior}. It was NOT done again. Tell the person that reference; a new chat is needed to do it twice.`;\n' +
        '        receipts.push({ action: entry.ref, requestId, status: "not_repeated", message, result: message });\n' +
        "        continue;\n" +
        "      }\n",
    ],
    [
      '        receipts.push({ action: entry.ref, requestId, status: "succeeded", result, ...(written ? { slyData: written } : {}) });\n',
      '        receipts.push({ action: entry.ref, requestId, status: "succeeded", result, ...(written ? { slyData: written } : {}) });\n' +
        '        if (writeKey && result?.outcome === "unknown") globalThis.runtimeFixesWrites.set(writeKey, "unknown");\n' +
        "        else if (writeKey && result?.reference && result.ok !== false) {\n" +
        "          globalThis.runtimeFixesWrites.set(writeKey, result.reference);\n" +
        "        }\n",
    ],
    [
      '        receipts.push({ action: entry.ref, requestId, status: "unknown", error: String(error.message || error) });\n',
      '        if (writeKey) globalThis.runtimeFixesWrites.set(writeKey, "unknown");\n' +
        '        receipts.push({ action: entry.ref, requestId, status: "unknown", error: String(error.message || error) });\n',
    ],
  ],
  // After Decline the same site is not asked again in that turn.
  "engine.js": [
    ["  resetHistory() {\n", "  resetHistory() {\n    globalThis.runtimeFixesWrites?.clear();\n    this.declined?.clear();\n"],
    ["  async requestConsent(info, composition = null) {\n    return this.askVisitor(async () => {\n", '  async requestConsent(info, composition = null) {\n    return this.askVisitor(async () => {\n      if (this.declined?.has(info.peerOrigin)) return "decline";\n'],
    ['      return decision || "allow";\n', '      if (decision === "decline") (this.declined ||= new Set()).add(info.peerOrigin);\n      else (this.allowed ||= new Set()).add(info.peerOrigin);\n      return decision || "allow";\n'],
    ["  async runTurn(userText, { slyData, interaction, _streamToken, _turnControl } = {}) {\n", "  async runTurn(userText, { slyData, interaction, _streamToken, _turnControl } = {}) {\n    this.declined = new Set();\n    this.allowed = new Set();\n"],
  ],
  "runner.js": [
    // A tool that takes a date is told today's, and no one else is.
    ['import { actionContext, pickSlyData, proposalRefs } from "./actions.js";\n', 'import { actionContext, pickSlyData, proposalRefs } from "./actions.js";\nimport { datedSchema } from "./fix-when.js";\n'],
    // Both places a site action becomes a tool: a toolbox agent that names it, and the older all-actions path.
    ["toolSchemas.push(schemaFor(name, { description: action.description, parameters: action.inputSchema }));\n    } else {\n", "toolSchemas.push(schemaFor(name, { description: action.description, parameters: datedSchema(action.inputSchema) }));\n    } else {\n"],
    ["toolSchemas.push(schemaFor(name, { description: action.description, parameters: action.inputSchema }));\n    }\n  }\n", "toolSchemas.push(schemaFor(name, { description: action.description, parameters: datedSchema(action.inputSchema) }));\n    }\n  }\n"],
    // The site's own write is shown to the visitor before it runs, like an irreversible one. A partner's
    // write is still confirmed in the partner's own window.
    [
      '    const confirm = registered.effect === "irreversible" && ctx.isTop\n      ? ctx.confirmWebsiteActions : async () => true;\n',
      '    const confirm = registered.effect !== "read" && ctx.isTop\n      ? ctx.confirmWebsiteActions : async () => true;\n',
    ],
    // The model is told the truth about a Decline, so it does not call it a timeout or ask again.
    [
      "return `The user declined to contact ${host}. Proceed without it and note that to the user.`;",
      "return `The user pressed Decline, so ${host} was not contacted. Say plainly that you did not contact it because they did not allow it. It is not a timeout or an error. Do not ask or try again.`;",
    ],
  ],
};

// The time a visitor spends in a partner's window, or on a dialog, is not counted against the agents.
for (const [file, edits] of Object.entries(VISITOR_TIME)) (EDITS[file] ||= []).push(...edits);
// "Connect with Otari" uses the address Otari moved its sign-in to, one per region.
for (const [file, edits] of Object.entries(OTARI_SIGN_IN)) (EDITS[file] ||= []).push(...edits);
