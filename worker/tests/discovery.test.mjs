import { test, afterEach } from "node:test";
import { resetDiscoveryMemo } from "../src/discovery.js";
afterEach(() => resetDiscoveryMemo());
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { parseDirectory, domainFromIdentifier, DIRECTORY_URL, NANDA_SEARCH_URL } from "../src/discovery.js";
import { env, callWorker } from "./helpers.mjs";

const markdown = readFileSync(new URL("./fixtures/agentic_websites.md", import.meta.url), "utf8");
const saved = globalThis.fetch;
let fetched = [];
function stub(handler) {
  globalThis.fetch = async (url, init) => {
    fetched.push(String(url));
    return handler(String(url), init);
  };
}
afterEach(() => {
  globalThis.fetch = saved;
  fetched = [];
});

test("parses the official directory table", () => {
  const entries = parseDirectory(markdown);
  assert.ok(entries.length >= 17, "entries: " + entries.length);
  const desk = entries.find((e) => e.name === "Deadline Desk");
  assert.equal(desk.url, "https://deadline-desk-agent.vercel.app/");
  assert.equal(desk.agentUrl, "https://deadline-desk-agent.vercel.app/deadline_desk.network.json");
  for (const e of entries) assert.match(e.url, /^https:\/\//);
});

test("directory route returns parsed entries", async () => {
  stub(async () => new Response(markdown, { status: 200 }));
  const r = await callWorker(worker, env(), "GET", "/directory");
  assert.equal(r.status, 200);
  assert.ok(r.json.entries.length >= 17);
  assert.equal(typeof r.json.fetchedAt, "string");
});

test("directory upstream failure is directory_unavailable", async () => {
  stub(async () => {
    throw new TypeError("network down");
  });
  const r = await callWorker(worker, env(), "GET", "/directory");
  assert.equal(r.status, 503);
  assert.equal(r.json.reason, "directory_unavailable");
});

test("nanda search maps results and caps them", async () => {
  const results = Array.from({ length: 30 }, (_, i) => ({ org_id: "org" + i, display_name: "Org " + i, identifier: "urn:air:triplab.ai:catalog:root", domain_verified: true }));
  stub(async () => new Response(JSON.stringify({ query: "travel", count: 30, results }), { status: 200, headers: { "content-type": "application/json" } }));
  const r = await callWorker(worker, env(), "GET", "/nanda/search?q=travel");
  assert.equal(r.status, 200);
  assert.equal(r.json.results.length, 20);
  assert.deepEqual(r.json.results[0], { orgId: "org0", name: "Org 0", domain: "triplab.ai", identifier: "urn:air:triplab.ai:catalog:root", domainVerified: true });
  assert.ok(fetched[0].startsWith(NANDA_SEARCH_URL + "?q=travel"));
});

test("nanda query length is checked", async () => {
  stub(async () => new Response("{}"));
  for (const q of ["a", "x".repeat(81)]) {
    const r = await callWorker(worker, env(), "GET", "/nanda/search?q=" + q);
    assert.equal(r.status, 400);
    assert.equal(r.json.reason, "invalid_query");
  }
  assert.equal(fetched.length, 0);
});

test("nanda upstream failure is nanda_unavailable", async () => {
  stub(async () => new Response("down", { status: 502 }));
  const r = await callWorker(worker, env(), "GET", "/nanda/search?q=travel");
  assert.equal(r.status, 503);
  assert.equal(r.json.reason, "nanda_unavailable");
});

test("domain comes from the identifier only when it is a hostname", () => {
  assert.equal(domainFromIdentifier("urn:air:triplab.ai:catalog:root"), "triplab.ai");
  assert.equal(domainFromIdentifier("urn:air:host39.org:personal:someone"), "host39.org");
  assert.equal(domainFromIdentifier("urn:air:not a host:x"), null);
  assert.equal(domainFromIdentifier("nonsense"), null);
});

test("only the two fixed hosts are fetched", async () => {
  stub(async (url) => (url.startsWith(DIRECTORY_URL) ? new Response(markdown) : new Response(JSON.stringify({ results: [] }))));
  await callWorker(worker, env(), "GET", "/directory");
  await callWorker(worker, env(), "GET", "/nanda/search?q=https://evil.example");
  assert.ok(fetched.length >= 2);
  for (const url of fetched) assert.ok(url.startsWith(DIRECTORY_URL) || url.startsWith(NANDA_SEARCH_URL), url);
  assert.equal(DIRECTORY_URL, "https://raw.githubusercontent.com/cognizant-ai-labs/agentic-web/main/docs/agentic_websites.md");
  assert.equal(NANDA_SEARCH_URL, "https://api.nandaindex.org/api/v1/search");
});

test("discovery routes need the backend key", async () => {
  assert.equal((await callWorker(worker, env(), "GET", "/directory", { auth: null })).status, 403);
});
