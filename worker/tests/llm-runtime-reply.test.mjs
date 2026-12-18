// The free AI's own reply (at its limit) reads as a normal answer in the pinned runtime's chat client.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { sayInChat, BUSY } from "../src/llm.js";

const LLM = fileURLToPath(new URL("../../web/public/runtime/llm.js", import.meta.url));

test("the runtime's chat client shows the busy reply as the assistant's answer", { skip: !existsSync(LLM) && "build web/public/runtime first" }, async () => {
  globalThis.location = new URL("https://w3gent.vercel.app/");
  const { LlmClient } = await import(pathToFileURL(LLM).href);
  for (const stream of [true, false]) {
    globalThis.fetch = async (url, init) => sayInChat(BUSY, JSON.parse(init.body));
    const client = new LlmClient({ baseUrl: "https://w3gent.vercel.app/api/llm/v1", apiKey: "", publisherFunded: true });
    const out = await client.chat({ model: "nvidia/nemotron-3.5-super-vl-120b-a12b", stream, messages: [{ role: "user", content: "hi" }], tools: [] });
    assert.equal(JSON.stringify(out).includes(BUSY), true, JSON.stringify(out).slice(0, 300));
  }
});
