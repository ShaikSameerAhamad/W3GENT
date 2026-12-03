// webmcp/ (owner design 10.2): the upstream template, its two install lines and the plain truth.
import { WEBMCP_TEMPLATE } from "./webmcp-template.js";

export function webmcpFiles({ header }) {
  const js = `// ${header}
// From cognizant-ai-labs/agentic-web PR #107 (head 53a1df74c505), Apache License 2.0, unchanged below.
${WEBMCP_TEMPLATE}`;
  const readme = `<!-- ${header} -->
# WebMCP for your site

Only Chromium browsers have WebMCP today, behind a trial or a flag. Your site works as before everywhere else.

It registers your own actions from \`site-actions.js\`, the ones your site's assistant uses,
never the bridge actions that belong to partner sites. Irreversible actions ask the visitor
to confirm on your page.

## Install

1. Copy \`webmcp.js\` next to your \`site-actions.js\`.
2. In \`site.js\`, add the import, and after the runtime boots, register:

\`\`\`js
import { SiteWebMCP } from "./webmcp.js";
SiteWebMCP.register({ confirm: AssistantMount.review });
\`\`\`

## Chrome

To turn it on for visitors, register your origin for Chrome's WebMCP origin trial and add its
token to \`index.html\`. For local checks, use \`chrome://flags/#enable-webmcp-testing\`.

Template: https://github.com/cognizant-ai-labs/agentic-web/pull/107 (Apache License 2.0).
`;
  return [
    { path: "webmcp/webmcp.js", text: js },
    { path: "webmcp/README.md", text: readme },
  ];
}
