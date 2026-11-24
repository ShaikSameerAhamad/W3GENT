import { test } from "node:test";
import assert from "node:assert/strict";
import { runCompare, COMPARE_PURPOSE } from "../src/lib/agentic/compare.js";

const sites = [
  { networkUrl: "https://a.example/n", name: "A", origin: "https://a.example" },
  { networkUrl: "https://b.example/n", name: "B", origin: "https://b.example" },
  { networkUrl: "https://c.example/n", name: "C", origin: "https://c.example" },
];
const answering = (calls) => async (networkUrl, question) => (calls.push([networkUrl, question]), { outcome: "passed", reason: null, reply: "answer from " + networkUrl });
const allow = async () => true;

test("answers come back in the chosen order", async () => {
  const calls = [];
  const r = await runCompare(sites, "Is the X1 in stock?", { ask: allow, runOne: answering(calls) });
  assert.deepEqual(r.map((x) => x.name), ["A", "B", "C"]);
  assert.ok(r.every((x) => x.outcome === "answered" && x.reason === null && typeof x.ms === "number"));
  assert.equal(r[1].answer, "answer from https://b.example/n");
});

test("a declined site is marked declined and the others still run", async () => {
  const calls = [];
  const asked = [];
  const ask = async (origin, purpose) => (asked.push([origin, purpose]), origin !== "https://b.example");
  const r = await runCompare(sites, "q", { ask, runOne: answering(calls) });
  assert.deepEqual(r.map((x) => x.outcome), ["answered", "declined", "answered"]);
  assert.equal(r[1].answer, null);
  assert.deepEqual(calls.map((c) => c[0]), ["https://a.example/n", "https://c.example/n"], "the declined site is never contacted");
  assert.deepEqual(asked[0], ["https://a.example", COMPARE_PURPOSE]);
  assert.equal(COMPARE_PURPOSE, "ask its agents your question in your browser");
});

test("a failed site keeps its reason", async () => {
  const runOne = async (u) => (u.includes("b.") ? { outcome: "failed", reason: "blocked_by_cors", reply: null } : { outcome: "passed", reason: null, reply: "ok" });
  const r = await runCompare(sites.slice(0, 2), "q", { ask: allow, runOne });
  assert.deepEqual(r.map((x) => [x.outcome, x.reason]), [["answered", null], ["failed", "blocked_by_cors"]]);
});

test("the question is passed unchanged and answers are capped", async () => {
  const calls = [];
  const runOne = async (u, q) => (calls.push(q), { outcome: "passed", reason: null, reply: "x".repeat(5000) });
  const r = await runCompare(sites.slice(0, 2), "  Exact question?  ", { ask: allow, runOne });
  assert.deepEqual(calls, ["Exact question?", "Exact question?"]);
  assert.equal(r[0].answer.length, 2000);
});

test("2 to 4 sites and a 1 to 500 character question", async () => {
  const runOne = answering([]);
  await assert.rejects(runCompare(sites.slice(0, 1), "q", { ask: allow, runOne }), /2 to 4 sites/);
  await assert.rejects(runCompare([...sites, ...sites], "q", { ask: allow, runOne }), /2 to 4 sites/);
  await assert.rejects(runCompare(sites.slice(0, 2), "   ", { ask: allow, runOne }), /question/);
  await assert.rejects(runCompare(sites.slice(0, 2), "x".repeat(501), { ask: allow, runOne }), /question/);
});
