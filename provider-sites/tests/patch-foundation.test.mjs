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

test("patch throws when the ui.js needle is missing", () => {
  const broken = mkdtempSync(join(tmpdir(), "w3-broken-"));
  cpSync(PRISTINE, broken, { recursive: true });
  const file = join(broken, "ui.js");
  writeFileSync(file, readFileSync(file, "utf8").replace("export const API_KEY_PROVIDERS = [", "export const PROVIDERS_X = ["));
  assert.throws(() => applyFoundation(broken), /Foundation hook missing/);
  rmSync(broken, { recursive: true, force: true });
});

test("patching twice is refused instead of double-applied", () => {
  assert.throws(() => applyFoundation(dir), /already applied/);
});

test("the runtime is not patched for free calls: llm.js is upstream's own", () => {
  assert.equal(readFileSync(join(dir, "llm.js"), "utf8"), readFileSync(join(PRISTINE, "llm.js"), "utf8"));
});

const manifestOf = (site) => JSON.parse(readFileSync(join(ROOT, site, "public", "agent-manifest.json"), "utf8"));

for (const site of ["voltparts", "mendwell"]) {
  test(`${site}: its own router is declared publisher funded, apart from the visitor's`, () => {
    const m = manifestOf(site);
    assert.equal(m.llm_router.publisher_funded, true);
    assert.notEqual(m.llm_router.byok_router, m.llm_router.base_url);
    const free = runtime.engine.selectTopRouter(m, "", "");
    assert.deepEqual([free.baseUrl, free.publisherFunded], [m.llm_router.base_url, true]);
    const own = runtime.engine.selectTopRouter(m, "", "otk_abc");
    assert.deepEqual([own.baseUrl, own.publisherFunded], [m.llm_router.byok_router, false]);
    assert.equal(runtime.engine.selectTopRouter(m, "https://w3gent-nvidia-router.vercel.app/api", "nvapi-abc").baseUrl, "https://w3gent-nvidia-router.vercel.app/api");
  });
}

test("a publisher-funded call sends no key, even when the visitor has one", async () => {
  const calls = recordFetch();
  await chat(new runtime.llm.LlmClient({ baseUrl: SITE + "/api/llm/v1", apiKey: "sk-visitor-secret", publisherFunded: true }));
  assert.equal(calls[0].url, SITE + "/api/llm/v1/chat/completions");
  assert.equal(calls[0].init.headers.Authorization, undefined);
});

test("without that declaration a keyless call is refused", async () => {
  recordFetch();
  await assert.rejects(chat(new runtime.llm.LlmClient({ baseUrl: "https://api.otari.ai/api/v1", apiKey: "" })), /An AI provider key is required/);
});

test("providerForApiKey('nvapi-…') returns the NVIDIA preset through the relay", () => {
  const p = runtime.ui.providerForApiKey("nvapi-abc123");
  assert.equal(p.name, "NVIDIA");
  assert.equal(p.router, "https://w3gent-nvidia-router.vercel.app/api");
  assert.equal(p.model, "nvidia/nemotron-3.5-super-vl-120b-a12b");
  assert.deepEqual(p, NVIDIA_PROVIDER);
});
