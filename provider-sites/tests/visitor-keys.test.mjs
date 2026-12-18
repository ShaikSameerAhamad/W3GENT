// A visitor's own key goes straight to the provider they chose, never through a server of ours
// (challenge office hours, 17 Dec 2026: "Breaking this rule disqualifies the entry").
// Reads each site's local build (node scripts/build-local.mjs <site>).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OURS = /vercel\.app|workers\.dev|w3gent|voltparts|mendwell/i;

for (const site of ["voltparts", "mendwell"]) {
  test(`${site}: every key preset in AI model settings points at the provider itself`, async () => {
    globalThis.location = new URL(`https://${site}-agentic.vercel.app/`);
    const ui = await import(pathToFileURL(join(ROOT, ".build", site, "public", "runtime", "ui.js")) + `?${site}`);
    assert.ok(ui.API_KEY_PROVIDERS.length > 3);
    for (const p of ui.API_KEY_PROVIDERS) assert.doesNotMatch(p.router, OURS, p.name);
  });

  test(`${site}: the page may not send anything to a key relay`, () => {
    const config = readFileSync(join(ROOT, site, "vercel.json"), "utf8");
    assert.doesNotMatch(config, /nvidia-router/);
    assert.doesNotMatch(readFileSync(join(ROOT, site, "package.json"), "utf8"), /patch-foundation/);
  });
}

const SITE = "https://voltparts-agentic.vercel.app";
const runtimeFile = (name) => pathToFileURL(join(ROOT, ".build", "voltparts", "public", "runtime", name));
const manifestOf = (site) => JSON.parse(readFileSync(join(ROOT, site, "public", "agent-manifest.json"), "utf8"));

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

for (const site of ["voltparts", "mendwell"]) {
  test(`${site}: the free AI is the site's own router, and a visitor key goes to the BYOK router`, async () => {
    globalThis.location = new URL(SITE + "/");
    const engine = await import(runtimeFile("engine.js"));
    const m = manifestOf(site);
    assert.equal(m.llm_router.publisher_funded, true);
    const free = engine.selectTopRouter(m, "", "");
    assert.deepEqual([free.baseUrl, free.publisherFunded], [m.llm_router.base_url, true]);
    const own = engine.selectTopRouter(m, "", "otk_abc");
    assert.deepEqual([own.baseUrl, own.publisherFunded], [m.llm_router.byok_router, false]);
    assert.doesNotMatch(m.llm_router.byok_router, OURS);
  });
}

test("a free-AI call sends no key, even when the visitor has one", async () => {
  globalThis.location = new URL(SITE + "/");
  const llm = await import(runtimeFile("llm.js"));
  const calls = recordFetch();
  await chat(new llm.LlmClient({ baseUrl: SITE + "/api/llm/v1", apiKey: "sk-visitor-secret", publisherFunded: true }));
  assert.equal(calls[0].url, SITE + "/api/llm/v1/chat/completions");
  assert.equal(calls[0].init.headers.Authorization, undefined);
});

test("a visitor key goes only to the provider the visitor chose", async () => {
  globalThis.location = new URL(SITE + "/");
  const llm = await import(runtimeFile("llm.js"));
  const calls = recordFetch();
  await chat(new llm.LlmClient({ baseUrl: "https://api.otari.ai/api/v1", apiKey: "otk_visitor" }));
  assert.equal(new URL(calls[0].url).origin, "https://api.otari.ai");
  assert.equal(calls[0].init.headers.Authorization, "Bearer otk_visitor");
});
