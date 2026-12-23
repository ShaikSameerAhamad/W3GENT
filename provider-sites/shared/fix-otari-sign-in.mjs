// "Connect with Otari" works again. Otari moved its app sign-in from otari.ai to one API host per region
// with no redirect, so the pinned runtime's button stopped on an error page (404 wrong_host). These are the
// edits the official runtime made on 20 Dec 2026 (agentic-web d99f0104a and 02f289a73): each region signs in,
// names itself as issuer and swaps the code on its own host, and the panel has a button for each region.
// Self-contained: provider sites copy this file.
import fs from "node:fs";
import path from "node:path";

export const OTARI_SIGN_IN = {
  "otari-connect.js": [
    ['  static ISSUER = "https://otari.ai";\n', '  static ISSUER = "https://api.otari.ai";\n'],
    ['  static AUTHORIZE_URL = "https://otari.ai/api/v1/oauth/apps/authorize";\n', '  static AUTHORIZE_URL = "https://api.otari.ai/api/v1/oauth/apps/authorize";\n'],
    [
      '  static TOKEN_URL = "https://otari.ai/api/v1/oauth/apps/token";\n',
      '  static TOKEN_URL = "https://api.otari.ai/api/v1/oauth/apps/token";\n\n' +
        "  // The EU region's own sign-in. An Otari account belongs to one region.\n" +
        '  static EU_ISSUER = "https://eu.api.otari.ai";\n' +
        '  static EU_AUTHORIZE_URL = "https://eu.api.otari.ai/api/v1/oauth/apps/authorize";\n' +
        '  static EU_TOKEN_URL = "https://eu.api.otari.ai/api/v1/oauth/apps/token";\n\n' +
        "  static signInFor(region) {\n" +
        '    return region === "eu"\n' +
        "      ? { issuer: OtariConnect.EU_ISSUER, authorize: OtariConnect.EU_AUTHORIZE_URL, token: OtariConnect.EU_TOKEN_URL }\n" +
        "      : { issuer: OtariConnect.ISSUER, authorize: OtariConnect.AUTHORIZE_URL, token: OtariConnect.TOKEN_URL };\n" +
        "  }\n",
    ],
    ["  static async connect(report) {\n", "  static async connect(report, region) {\n"],
    ["      await OtariConnect.start();\n", "      await OtariConnect.start(region);\n"],
    ["  static async start() {\n", '  static async start(region = "us") {\n'],
    ["    const pending = {\n      verifier,\n", '    const pending = {\n      region: region === "eu" ? "eu" : "us",\n      verifier,\n'],
    ["    const url = new URL(OtariConnect.AUTHORIZE_URL);\n", "    const url = new URL(OtariConnect.signInFor(pending.region).authorize);\n"],
    // The reply must name the region the sign-in started in, not just any Otari host.
    ["    if (issuer !== OtariConnect.ISSUER) {\n", "    if (issuer !== OtariConnect.signInFor(pending.region).issuer) {\n"],
    ['"the reply did not come from otari.ai"', '"the reply did not come from Otari"'],
    ['    if (typeof pending.startedAt !== "number") return null;\n', '    if (typeof pending.startedAt !== "number") return null;\n    if (pending.region !== "us" && pending.region !== "eu") return null;\n'],
    ["      response = await fetch(OtariConnect.TOKEN_URL, {\n", "      response = await fetch(OtariConnect.signInFor(pending.region).token, {\n"],
  ],
  "ui.js": [
    ['[canConnectOtari && "Connect with Otari", ', '[canConnectOtari && "Connect with Otari (US or EU)", '],
    [
      '        <button id="ns-connect-otari" type="button">Connect with Otari</button>` : ""}\n',
      '        <button id="ns-connect-otari" type="button">Connect with Otari (US)</button>\n        <button id="ns-connect-otari-eu" type="button">Connect with Otari (EU)</button>` : ""}\n',
    ],
    ["Connect with Otari: sign in to otari.ai and approve", "Connect with Otari: pick the region your Otari account is in, sign in to otari.ai and approve"],
    [
      '    "click",\n    OtariConnect.connect.bind(OtariConnect, setProfileHint),\n  );\n',
      '    "click",\n    OtariConnect.connect.bind(OtariConnect, setProfileHint, "us"),\n  );\n' +
        '  root.querySelector("#ns-connect-otari-eu")?.addEventListener(\n    "click",\n    OtariConnect.connect.bind(OtariConnect, setProfileHint, "eu"),\n  );\n',
    ],
  ],
};

// Edits the runtime folder in place. Every needle is checked first; on any mismatch nothing is written.
export function applyOtariSignIn(runtimeDir) {
  const out = [];
  for (const [name, edits] of Object.entries(OTARI_SIGN_IN)) {
    const file = path.join(runtimeDir, name);
    const raw = fs.readFileSync(file, "utf8");
    let text = raw.replace(/\r\n/g, "\n");
    for (const [needle, to] of edits) {
      const count = text.split(needle).length - 1;
      if (count !== 1) throw Error(`otari sign-in: ${name} has ${count} matches for ${JSON.stringify(needle.slice(0, 50))}; nothing was changed`);
      text = text.replace(needle, () => to);
    }
    out.push([file, raw.includes("\r\n") ? text.replace(/\n/g, "\r\n") : text]);
  }
  for (const [file, text] of out) fs.writeFileSync(file, text);
}
