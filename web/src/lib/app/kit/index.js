// The Export kit (owner design 10): files built in the browser from the actions a site shares.
import { siteDisplayName } from "../site-name.js";
import { declarationFor } from "./declaration.js";
import { hookSource, oneLine } from "./hook.js";
import { mcpFiles } from "./mcp.js";
import { skillFiles } from "./skill.js";
import { webmcpFiles } from "./webmcp.js";
export { zipStored } from "./zip.js";

export const KIT_VERSION = "w3gent-kit-v1";

export function buildKit({ site, caps, key, date, declaration = {} }) {
  const name = oneLine(siteDisplayName(site));
  const header = `Made with W3GENT · ${KIT_VERSION} · ${date} · network file ${site.networkHash}`;
  const sorted = [...caps].sort((a, b) => a.actionName.localeCompare(b.actionName));
  const common = { site, name, caps: sorted, header };
  const files = [...skillFiles(common), ...webmcpFiles(common), ...mcpFiles(common), { path: "w3gent.json", text: JSON.stringify(declarationFor({ ...common, choices: declaration }), null, 2) + "\n" }];
  if (key) {
    files.push(
      { path: "bridge/w3gent-calls.js", text: hookSource({ key, header }) },
      {
        path: "bridge/README.md",
        text: `<!-- ${header} -->
# The call hook

It counts calls to your shared bridge actions: who called, which action and the outcome.
Never arguments, results or chat text.

1. Put \`w3gent-calls.js\` next to your \`bridge-actions.js\`.
2. Add these two lines there, the second one first thing inside \`registerActions\`:

\`\`\`js
import { wrapActions } from "./w3gent-calls.js";
x = wrapActions(x); // x is the registry registerActions receives
\`\`\`

3. If your bridge pages send a Content-Security-Policy, add https://w3gent.vercel.app to \`connect-src\`.
   Without it your actions still work; the calls just aren't counted.
`,
      },
    );
  }
  return { files };
}
