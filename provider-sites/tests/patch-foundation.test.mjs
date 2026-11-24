// Runs the foundation patch on a pristine copy of the pinned runtime (from a local build:
// node scripts/build-local.mjs voltparts) and checks the patched behaviour.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL, fileURLToPath } from "node:url";
import { applyFoundation, NVIDIA_PROVIDER } from "../shared/patch-foundation.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PRISTINE = join(ROOT, ".build", "voltparts", ".official", "skills", "agentify-website", "runtime");
const SITE = "https://voltparts-agentic.vercel.app";
let dir;
let runtime;

before(async () => {
  assert.ok(existsSync(PRISTINE), "run node scripts/build-local.mjs voltparts first");
  dir = mkdtempSync(join(tmpdir(), "w3-runtime-"));
  cpSync(PRISTINE, dir, { recursive: true });
  applyFoundation(dir);
  globalThis.location = new URL(SITE + "/");
  runtime = {
    llm: await import(pathToFileURL(join(dir, "llm.js"))),
    ui: await import(pathToFileURL(join(dir, "ui.js"))),
    engine: await import(pathToFileURL(join(dir, "engine.js"))),
  };
});
after(() => rmSync(dir, { recursive: true, force: true }));

function recordFetch() {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const sse = 'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
    return new Response(sse, { headers: { "content-type": "text/event-stream" } });
  };
  return calls;
}

const chat = (client) => client.chat({ model: "nvidia/nemotron-3.5-super-vl-120b-a12b", messages: [{ role: "user", content: "hi" }], tools: [] });

test("patch throws when the llm.js needle is missing", () => {
  const broken = mkdtempSync(join(tmpdir(), "w3-broken-"));
  cpSync(PRISTINE, broken, { recursive: true });
  const file = join(broken, "llm.js");
  writeFileSync(file, readFileSync(file, "utf8").replace('this.apiKey === "demo"', 'this.apiKey === "x"'));
  assert.throws(() => applyFoundation(broken), /Foundation hook missing/);
  rmSync(broken, { recursive: true, force: true });
});

test("patching twice is refused instead of double-applied", () => {
  assert.throws(() => applyFoundation(dir), /Foundation hook missing|already applied/);
});

test("keyless LlmClient calls the site's own /api/llm/v1 router", async () => {
  const calls = recordFetch();
  const client = new runtime.llm.LlmClient({ baseUrl: SITE + "/api/llm/v1", apiKey: "" });
  await chat(client);
  assert.equal(calls[0].url, SITE + "/api/llm/v1/chat/completions");
  assert.equal(calls[0].init.headers.Authorization, undefined);
});

test("keyless LlmClient still refuses another provider", async () => {
  recordFetch();
  const client = new runtime.llm.LlmClient({ baseUrl: "https://api.otari.ai/api/v1", apiKey: "" });
  await assert.rejects(chat(client), /An AI provider key is required/);
});

test("keyless LlmClient refuses a same-origin path outside /api/llm/", async () => {
  recordFetch();
  const client = new runtime.llm.LlmClient({ baseUrl: SITE + "/api/other/v1", apiKey: "" });
  await assert.rejects(chat(client), /An AI provider key is required/);
});

test("providerForApiKey('nvapi-…') returns the NVIDIA preset through the relay", () => {
  const p = runtime.ui.providerForApiKey("nvapi-abc123");
  assert.equal(p.name, "NVIDIA");
  assert.equal(p.router, "https://w3gent-nvidia-router.vercel.app/api");
  assert.equal(p.model, "nvidia/nemotron-3.5-super-vl-120b-a12b");
  assert.deepEqual(p, NVIDIA_PROVIDER);
});

test("selectTopRouter: no key → free router; key + relay override → relay; key only → byok_router", () => {
  const manifest = { llm_router: { base_url: SITE + "/api/llm/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" } };
  assert.deepEqual(runtime.engine.selectTopRouter(manifest, "", ""), { baseUrl: SITE + "/api/llm/v1", mock: false, upgradedToByok: false });
  assert.equal(runtime.engine.selectTopRouter(manifest, "https://w3gent-nvidia-router.vercel.app/api", "nvapi-abc").baseUrl, "https://w3gent-nvidia-router.vercel.app/api");
  assert.equal(runtime.engine.selectTopRouter(manifest, "", "otk_abc").baseUrl, "https://api.otari.ai/api/v1");
});

test("isOwnFreeRouter is exported for the UI and matches only this site's /api/llm/", () => {
  assert.equal(runtime.llm.isOwnFreeRouter(SITE + "/api/llm/v1"), true);
  assert.equal(runtime.llm.isOwnFreeRouter("https://api.otari.ai/api/v1"), false);
  assert.equal(runtime.llm.isOwnFreeRouter(SITE + "/api/other"), false);
});

test("the chat UI's two key checks let the free router through", () => {
  const ui = readFileSync(join(dir, "ui.js"), "utf8");
  assert.match(ui, /import \{ isOwnFreeRouter \} from "\.\/llm\.js";/);
  assert.ok(ui.includes('const needsByok = !engine.mockLLM && (!engine.byokKey || engine.byokKey === "demo") && !isOwnFreeRouter(engine.userRouter?.baseUrl);'), "mount-time setup gate not patched");
  assert.ok(ui.includes('if (requireActiveKey && !engine.mockLLM && (!engine.byokKey || engine.byokKey === "demo") && !isOwnFreeRouter(engine.userRouter?.baseUrl)) {'), "send-time key gate not patched");
});
