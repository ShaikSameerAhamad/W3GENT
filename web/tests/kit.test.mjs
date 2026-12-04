// O3: the Export kit's files, built from a site's shared actions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildKit, zipStored, KIT_VERSION } from "../src/lib/app/kit/index.js";
import { WEBMCP_TEMPLATE } from "../src/lib/app/kit/webmcp-template.js";
import { readStoredZip } from "../../worker/src/agent-pkg.js";
import { parseDeclaration } from "../../worker/src/declaration.js";

const ORIGIN = "https://voltparts-agentic.vercel.app";
const site = { origin: ORIGIN, networkUrl: ORIGIN + "/parts_supply", networkName: "parts_supply", networkHash: "d".repeat(64), snapshot: { brand: "VoltParts", description: "Phone parts with live stock." } };
const schema = { type: "object", properties: { sku: { type: "string" } }, required: ["sku"], additionalProperties: false };
const caps = [
  { actionName: "get_part_availability", description: 'Live `price` | stock.\nPer "SKU".', effect: "read", inputSchema: schema },
  { actionName: "reserve_part", description: "Reserve a part.", effect: "irreversible", inputSchema: schema },
];
const build = (over = {}) => {
  const kit = buildKit({ site, caps, key: null, date: "2026-12-03", declaration: {}, ...over });
  return Object.fromEntries(kit.files.map((f) => [f.path, f.text]));
};

test("every text file names W3GENT, the kit version, the date and the network file's hash", () => {
  const files = build({ key: "w3rk_" + "k".repeat(43) });
  for (const [path, text] of Object.entries(files)) {
    if (path === "w3gent.json") continue;
    for (const part of ["W3GENT", KIT_VERSION, "2026-12-03", site.networkHash]) assert.ok(text.includes(part), `${path}: ${part}`);
  }
  assert.equal(KIT_VERSION, "w3gent-kit-v1");
});

test("SKILL.md has frontmatter, the network, the actions and the rules, whatever a description holds", () => {
  const md = build()["skill/SKILL.md"];
  assert.match(md, /^---\nname: voltparts\ndescription: ".+"\n---\n/);
  for (const words of ["Phone parts with live stock.", site.networkUrl, "open the site's own window", "Never send personal data unless the action asks for it", "Report only what the site returns"]) assert.ok(md.includes(words), words);
  const row = md.split("\n").find((l) => l.startsWith("| `get_part_availability`"));
  assert.ok(row.includes("\\|") && row.includes('Per "SKU".'));
  assert.equal(row.split(/(?<!\\)\|/).length, 6);
  assert.deepEqual(JSON.parse(build()["skill/references/actions.json"]).actions.map((a) => a.inputSchema), [schema, schema]);
});

test("the WebMCP files are the pinned upstream template, credited, with the install lines and the plain truth", () => {
  const files = build();
  assert.ok(files["webmcp/webmcp.js"].includes(WEBMCP_TEMPLATE));
  assert.ok(files["webmcp/webmcp.js"].includes("(head 53a1df74c505), Apache License 2.0"));
  assert.match(WEBMCP_TEMPLATE, /availability !== "bridge"/);
  for (const words of ['import { SiteWebMCP } from "./webmcp.js";', "SiteWebMCP.register({ confirm: AssistantMount.review });", "origin trial", "Only Chromium browsers have WebMCP today, behind a trial or a flag. Your site works as before everywhere else."]) assert.ok(files["webmcp/README.md"].includes(words), words);
});

test("the MCP starter runs: it lists the tools, stubs the reads and sends writes to the site", async () => {
  const files = build();
  const mod = await import("data:text/javascript;base64," + Buffer.from(files["mcp-server/src/index.js"]).toString("base64"));
  const rpc = async (method, params, id = 1) => {
    const r = await mod.default.fetch(new Request("https://mcp.example/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) }));
    return r.json();
  };
  assert.equal((await rpc("initialize", { protocolVersion: "2025-06-18" })).result.protocolVersion, "2025-06-18");
  const tools = (await rpc("tools/list")).result.tools;
  assert.deepEqual(tools.map((t) => t.name), ["get_part_availability", "reserve_part"]);
  assert.deepEqual(tools[0].inputSchema, schema);
  assert.ok(files["mcp-server/src/index.js"].includes("// TODO: call your API"));
  assert.equal((await rpc("tools/call", { name: "get_part_availability", arguments: { sku: "A" } })).result.isError, true);
  const write = (await rpc("tools/call", { name: "reserve_part", arguments: { sku: "A" } })).result;
  assert.match(write.content[0].text, /Confirm this on VoltParts: https:\/\/voltparts-agentic\.vercel\.app/);
  assert.equal((await rpc("tools/call", { name: "nope" })).error.code, -32602);
  assert.equal((await mod.default.fetch(new Request("https://mcp.example/mcp"))).status, 405);
  assert.ok(files["mcp-server/README.md"].includes("A starting point: fill in each tool's call to your API, then deploy."));
  for (const words of ["wrangler deploy", "agent-mcp.json"]) assert.ok(files["mcp-server/README.md"].includes(words), words);
  assert.ok(files["mcp-server/wrangler.toml"].includes('main = "src/index.js"'));
});

test("the MCP starter answers only versions it speaks and refuses batches", async () => {
  const mod = await import("data:text/javascript;base64," + Buffer.from(build()["mcp-server/src/index.js"]).toString("base64") + "#versions");
  const send = (body) => mod.default.fetch(new Request("https://mcp.example/mcp", { method: "POST", body: JSON.stringify(body) }));
  const init = await (await send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } })).json();
  assert.equal(init.result.protocolVersion, "2025-11-25");
  for (const body of [[{ jsonrpc: "2.0", id: 1, method: "ping" }], 5, null]) {
    const r = await send(body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal((await r.json()).error.code, -32600);
  }
});

test("w3gent.json starts closed, takes the owner's choices and passes W3GENT's parser", () => {
  const d = JSON.parse(build()["w3gent.json"]);
  assert.deepEqual(d.capabilities.map((c) => [c.action_name, c.reuse, c.embed_origins]), [["get_part_availability", "read", []], ["reserve_part", "none", []]]);
  assert.equal(parseDeclaration(d).ok, true);
  const watch = { actionName: "get_part_availability", feedUrl: ORIGIN + "/feed.json", itemKey: "sku", fields: ["stock"] };
  const w = JSON.parse(build({ declaration: { reuse: { reserve_part: "write", get_part_availability: "none" }, watch } })["w3gent.json"]);
  assert.deepEqual(w.capabilities.map((c) => c.reuse), ["none", "write"]);
  assert.deepEqual(w.capabilities[0].watch, { feed_url: watch.feedUrl, item_key: "sku", safe_fields: [{ name: "stock", type: "number" }], min_poll_interval_seconds: 60 });
  assert.equal(parseDeclaration(w).ok, true);
});

test("the hook ships only with a key, and says what to add", () => {
  assert.ok(!Object.keys(build()).some((p) => p.startsWith("bridge/")));
  const files = build({ key: "w3rk_" + "k".repeat(43) });
  assert.ok(files["bridge/w3gent-calls.js"].includes("w3rk_" + "k".repeat(43)));
  for (const words of ['import { wrapActions } from "./w3gent-calls.js";', "connect-src", "https://w3gent.vercel.app"]) assert.ok(files["bridge/README.md"].includes(words), words);
});

test("a site with no shared actions still builds, and says so", () => {
  const files = build({ caps: [] });
  assert.ok(files["skill/SKILL.md"].includes("This site shares no actions yet."));
  assert.deepEqual(JSON.parse(files["w3gent.json"]).capabilities, []);
});

test("the zip is a stored zip W3GENT's own reader accepts, byte for byte", () => {
  const { files } = buildKit({ site, caps, key: null, date: "2026-12-03", declaration: {} });
  const r = readStoredZip(zipStored([...files, { path: "extra/utf8.txt", text: "₹ 1,250" }]));
  assert.equal(r.ok, true, r.reason);
  const got = new TextDecoder().decode(r.files.get("extra/utf8.txt"));
  assert.equal(got, "₹ 1,250");
  assert.equal(r.files.size, files.length + 1);
});

test("the MCP starter's Worker name is always one Cloudflare accepts", () => {
  for (const networkName of ["维修 Shop!", "维修", "x".repeat(90)]) {
    const toml = build({ site: { ...site, networkName } })["mcp-server/wrangler.toml"];
    const name = toml.match(/name = "(.+)"/)[1];
    assert.match(name, /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/, networkName);
    assert.ok(name.length <= 63);
  }
});
