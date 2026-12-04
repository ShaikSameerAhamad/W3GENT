// mcp-server/ (owner design 10.3): a Cloudflare Worker that speaks MCP over Streamable HTTP, with
// one tool per shared action. W3GENT can't see which API a bridge action calls, so reads are stubs;
// writes only ever point at the site's own page.
const SERVER = `const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const text = (value, isError) => ({ content: [{ type: "text", text: value }], ...(isError ? { isError: true } : {}) });

async function callTool(name, args) {
  if (WRITES.has(name)) return text("Confirm this on " + SITE.name + ": " + SITE.url);
  const run = READS[name];
  return run(args);
}

export default {
  async fetch(request) {
    if (new URL(request.url).pathname !== "/mcp") return new Response("Not found", { status: 404 });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
    let message;
    try {
      message = await request.json();
    } catch {
      return reply({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }
    // One message per request: a batch is not a message.
    if (!message || typeof message !== "object" || Array.isArray(message)) return reply({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } }, 400);
    const { id, method, params = {} } = message;
    if (id === undefined) return new Response(null, { status: 202 });
    const result = (r) => reply({ jsonrpc: "2.0", id, result: r });
    const fail = (code, msg) => reply({ jsonrpc: "2.0", id, error: { code, message: msg } });
    if (method === "initialize") return result({ protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: SITE.name, version: "1.0.0" } });
    if (method === "ping") return result({});
    if (method === "tools/list") return result({ tools: TOOLS });
    if (method === "tools/call") {
      if (!TOOLS.some((t) => t.name === params.name)) return fail(-32602, "Unknown tool");
      try {
        return result(await callTool(params.name, params.arguments ?? {}));
      } catch {
        return result(text("The call failed.", true));
      }
    }
    return fail(-32601, "Method not found");
  },
};
`;

const stub = (c) => `  async ${c.actionName}(args) {
    // TODO: call your API
    return text("${c.actionName} isn't connected to your API yet.", true);
  },`;

export function mcpFiles({ site, name, caps, header }) {
  const tools = caps.map((c) => ({ name: c.actionName, description: c.description, inputSchema: c.inputSchema, annotations: { readOnlyHint: c.effect === "read" } }));
  const reads = caps.filter((c) => c.effect === "read");
  const index = `// ${header}
// A starting point: fill in each tool's call to your API, then deploy.
const SITE = ${JSON.stringify({ name, url: site.origin })};
const TOOLS = ${JSON.stringify(tools, null, 2)};
// Writes never act here: the visitor confirms them on your own page.
const WRITES = new Set(${JSON.stringify(caps.filter((c) => c.effect !== "read").map((c) => c.actionName))});
const READS = {
${reads.map(stub).join("\n")}
};

${SERVER}`;
  const stem = site.networkName.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 59).replace(/^-+|-+$/g, "");
  const worker = (stem || "site") + "-mcp";
  return [
    { path: "mcp-server/src/index.js", text: index },
    { path: "mcp-server/wrangler.toml", text: `# ${header}\nname = "${worker}"\nmain = "src/index.js"\ncompatibility_date = "2026-11-01"\n` },
    { path: "mcp-server/package.json", text: JSON.stringify({ name: worker, private: true, type: "module", description: header, scripts: { deploy: "wrangler deploy" }, devDependencies: { wrangler: "^4.0.0" } }, null, 2) + "\n" },
    {
      path: "mcp-server/README.md",
      text: `<!-- ${header} -->
# MCP server starter

A starting point: fill in each tool's call to your API, then deploy.

1. In \`src/index.js\`, replace each \`// TODO: call your API\` with a call to your own API.
2. \`npm install\`, then \`npx wrangler deploy\`.
3. Point your site's \`agent-mcp.json\` at \`https://<your-worker>.workers.dev/mcp\`.

Writes and irreversible actions only return a link to your page, where the visitor confirms.
This server has no sign-in: add one before a tool returns anything private.
`,
    },
  ];
}
