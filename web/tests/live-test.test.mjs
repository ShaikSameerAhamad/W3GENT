import { test } from "node:test";
import assert from "node:assert/strict";
import { runLiveTest, classifyError, PROBE, PRIVATE_PROBE_KEY } from "../src/lib/agentic/live-test.js";

const URL_GOOD = "https://peer.example/agents/peer_net";

// A stand-in for the runtime Engine: an EventTarget trace, loadTop, runtimeAllowedPeers, resolveRemote.
function fakeEngine({ invoke, resolveError, events = [] } = {}) {
  const trace = new EventTarget();
  const emit = (detail) => trace.dispatchEvent(new CustomEvent("event", { detail }));
  const engine = {
    trace,
    runtimeAllowedPeers: new Set(),
    loadTop: async () => ({}),
    requests: [],
    resolveRemote: async (url) => {
      if (resolveError) throw resolveError;
      return {
        func: async () => ({ description: "peer", parameters: { properties: { inquiry: { type: "string" } } } }),
        invoke: async (request) => {
          engine.requests.push(request);
          for (const e of events) emit(e);
          return invoke ? invoke(request) : { text: "I help with peer things." };
        },
      };
    },
  };
  return engine;
}

test("a non-empty reply passes and allows only the tested origin", async () => {
  const engine = fakeEngine();
  const r = await runLiveTest(URL_GOOD, { createEngine: async () => engine });
  assert.equal(r.outcome, "passed");
  assert.equal(r.reason, null);
  assert.equal(r.reply, "I help with peer things.");
  assert.deepEqual([...engine.runtimeAllowedPeers], ["https://peer.example"]);
  assert.equal(engine.requests[0].user_message.text, PROBE);
  assert.equal(PROBE, "In one sentence, what can you help with?");
  assert.ok(r.startedAt <= r.endedAt);
});

test("errors are classified", async () => {
  const cases = [
    ["Policy: x.example is not in peer's allowed_peers; refusing to contact it.", "policy_refused"],
    ["composition cycle detected: a -> b -> a", "cycle"],
    ["No published network named 'x' at peer.example; refusing to run a different network.", "network_not_found"],
    ["manifest fetch 404 for https://peer.example/agent-manifest.json", "manifest_not_found"],
    ["Failed to fetch", "blocked_by_cors"],
    ["LLM HTTP 429: busy", "model_error"],
    ["something else", "unknown"],
  ];
  for (const [message, reason] of cases) {
    assert.equal(classifyError(new Error(message)), reason, message);
    const r = await runLiveTest(URL_GOOD, { createEngine: async () => fakeEngine({ resolveError: new Error(message) }) });
    assert.equal(r.outcome, "failed");
    assert.equal(r.reason, reason, message);
  }
  assert.equal(classifyError(new TypeError("NetworkError when attempting to fetch resource.")), "blocked_by_cors");
});

test("an error string from the peer is a failure, not a reply", async () => {
  const engine = fakeEngine({ invoke: () => "Error from peer.example: composition cycle detected: a -> b -> a" });
  const r = await runLiveTest(URL_GOOD, { createEngine: async () => engine });
  assert.equal(r.outcome, "failed");
  assert.equal(r.reason, "cycle");
  assert.equal(r.reply, null);
});

test("an empty reply after the step limit is over_budget", async () => {
  const toolEnds = Array.from({ length: 12 }, (_, i) => ({ kind: "tool", phase: "end", tool: "loop_forever", status: "ok", id: "t" + i }));
  const engine = fakeEngine({ invoke: () => ({ text: "" }), events: toolEnds });
  const r = await runLiveTest(URL_GOOD, { createEngine: async () => engine });
  assert.equal(r.reason, "over_budget");
  const quiet = await runLiveTest(URL_GOOD, { createEngine: async () => fakeEngine({ invoke: () => ({ text: "  " }) }) });
  assert.equal(quiet.reason, "model_error");
});

test("the deadline fails as timeout", async () => {
  const engine = fakeEngine({ invoke: () => new Promise(() => {}) });
  const r = await runLiveTest(URL_GOOD, { createEngine: async () => engine, deadlineMs: 50 });
  assert.equal(r.outcome, "failed");
  assert.equal(r.reason, "timeout");
});

test("steps never carry payloads", async () => {
  const events = [
    { kind: "remote_call", phase: "start", origin: "w3gent.example", peerOrigin: "peer.example", network: "peer_net", requestPayload: { sly_data: {} }, prompt: "p", messages: [1], fetchedUrls: {} },
    { kind: "agent", phase: "end", agent: "front", network: "peer_net", durationMs: 12.6, status: "ok" },
    { kind: "agent", phase: "update", agent: "front", streamChunk: "abc" },
  ];
  const seen = [];
  const r = await runLiveTest(URL_GOOD, { createEngine: async () => fakeEngine({ events }), onStep: (s) => seen.push(s) });
  const allowed = ["kind", "phase", "origin", "peerOrigin", "network", "agent", "tool", "ms", "ok", "error", "note"];
  for (const s of r.steps) for (const k of Object.keys(s)) assert.ok(allowed.includes(k), "unexpected " + k);
  assert.equal(r.steps.length, 2, "stream updates are not steps");
  assert.deepEqual(r.steps[1], { kind: "agent", phase: "end", network: "peer_net", agent: "front", ms: 13, ok: true });
  assert.equal(seen.length, 2);
});

test("each run uses a fresh engine", async () => {
  let made = 0;
  const createEngine = async () => {
    made++;
    return fakeEngine();
  };
  await runLiveTest(URL_GOOD, { createEngine });
  await runLiveTest(URL_GOOD, { createEngine });
  assert.equal(made, 2);
});

test("further hops ask W3GENT's consent card, and a denial is passed to the runtime", async () => {
  let engine;
  let decision;
  const asked = [];
  await runLiveTest(URL_GOOD, {
    createEngine: async () =>
      (engine = fakeEngine({
        invoke: async () => {
          // A partner hop during the run goes through the engine's consent hook.
          decision = await engine.onConsent({ kind: "network", peerLabel: "Partner", peerOrigin: "partner.example", requestText: "Is the X1 battery in stock?" });
          return { text: "done" };
        },
      })),
    ask: async (origin, purpose) => (asked.push([origin, purpose]), false),
  });
  assert.equal(decision, "decline");
  // Deferred Plan 2 minor #10: the card names the partner, its host and what it will be asked.
  assert.deepEqual(asked, [["partner.example", 'let Partner (partner.example) run its agents in your browser for this live test. It will be asked: "Is the X1 battery in stock?"']]);
});

test("a reply after a policy refusal or cycle inside the run still fails", async () => {
  for (const [error, reason] of [["Policy: 127.0.0.1:8797 is not in fixture_outbound's allowed_peers; refusing to contact it.", "policy_refused"], ["composition cycle detected: a -> b -> a", "cycle"]]) {
    const events = [{ kind: "remote_fetch", phase: "end", status: "error", error }];
    const r = await runLiveTest(URL_GOOD, { createEngine: async () => fakeEngine({ events }) });
    assert.equal(r.outcome, "failed", error);
    assert.equal(r.reason, reason);
    assert.equal(r.reply, "I help with peer things.", "the reply is still shown");
  }
});

test("a cycle the runtime stopped by skipping a tool fails as cycle", async () => {
  const events = [{ kind: "composition_skip", phase: "note", agent: "cycle_front_b" }];
  const r = await runLiveTest(URL_GOOD, { createEngine: async () => fakeEngine({ events }) });
  assert.equal(r.outcome, "failed");
  assert.equal(r.reason, "cycle");
  assert.ok(r.steps.some((s) => s.kind === "composition_skip"), "the skip is in the trace");
});

test("after the deadline the run can no longer ask consent or add steps", async () => {
  let engine;
  const seen = [];
  const r = await runLiveTest(URL_GOOD, {
    createEngine: async () => (engine = fakeEngine({ invoke: () => new Promise(() => {}) })),
    deadlineMs: 50,
    ask: async () => true,
    onStep: (s) => seen.push(s),
  });
  assert.equal(r.reason, "timeout");
  assert.equal(await engine.onConsent({ peerOrigin: "late.example" }), "decline");
  engine.trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "agent", phase: "start", agent: "late" } }));
  assert.equal(seen.filter((s) => s.agent === "late").length, 0);
  assert.equal(r.steps.filter((s) => s.agent === "late").length, 0);
});

// MVP §6: private context is absent at the peer unless a named field is explicitly allowed.
// The live test hands the tested site a private field nobody can name in advance; it must not
// reach any partner the tested site calls.
test("the tested site gets a private probe field, and a partner hop that carries it fails", async () => {
  const leak = [{ kind: "remote_call", phase: "start", parent: "s4", origin: "peer.example", peerOrigin: "partner.example", requestPayload: { sly_data: { [PRIVATE_PROBE_KEY]: "<redacted>" } } }];
  const engine = fakeEngine({ events: leak });
  const r = await runLiveTest(URL_GOOD, { createEngine: async () => engine });
  assert.ok(PRIVATE_PROBE_KEY in engine.requests[0].sly_data, "the probe is sent to the tested site");
  assert.equal(r.outcome, "failed");
  assert.equal(r.reason, "private_context_leak");
  assert.equal(r.reply, "I help with peer things.");
  for (const s of r.steps) assert.ok(!JSON.stringify(s).includes(PRIVATE_PROBE_KEY) || s.note, "steps carry no payload");
});

test("partner hops without the probe, and W3GENT's own hop to the tested site, pass", async () => {
  const events = [
    { kind: "remote_call", phase: "start", parent: null, origin: "w3gent.example", peerOrigin: "peer.example", requestPayload: { sly_data: { [PRIVATE_PROBE_KEY]: "<redacted>" } } },
    { kind: "remote_call", phase: "start", parent: "s4", origin: "peer.example", peerOrigin: "partner.example", requestPayload: { sly_data: { order_id: "<redacted>" } } },
  ];
  const r = await runLiveTest(URL_GOOD, { createEngine: async () => fakeEngine({ events }) });
  assert.equal(r.outcome, "passed");
});

// Plan 4 Task 6: Compare asks a site the visitor's own question.
test("a custom question replaces the probe", async () => {
  const engine = fakeEngine();
  await runLiveTest(URL_GOOD, { createEngine: async () => engine, question: "Is the X1 in stock?" });
  assert.equal(engine.requests[0].user_message.text, "Is the X1 in stock?");
  const plain = fakeEngine();
  await runLiveTest(URL_GOOD, { createEngine: async () => plain });
  assert.equal(plain.requests[0].user_message.text, PROBE);
});

// Plan 8: runtime 295c757 returns { result: { text }, slyData } and throws "Error from <host>: ..." on failure.
test("the newer runtime's reply shape passes, and its thrown peer error is classified", async () => {
  const ok = await runLiveTest(URL_GOOD, { createEngine: async () => fakeEngine({ invoke: () => ({ result: { text: "Fixture site reply." }, slyData: {} }) }) });
  assert.equal(ok.outcome, "passed");
  assert.equal(ok.reply, "Fixture site reply.");
  const bad = await runLiveTest(URL_GOOD, { createEngine: async () => fakeEngine({ invoke: () => { throw new Error("Error from peer.example: composition cycle detected: a -> b -> a"); } }) });
  assert.equal(bad.outcome, "failed");
  assert.equal(bad.reason, "cycle");
});

test("the newer runtime's step-limit error is over_budget", () => {
  assert.equal(classifyError(new Error("Error from peer.example: Agent loop_front used all 12 of its steps on tool calls and gave no answer.")), "over_budget");
});

// Owner's test 8 (22 Dec 2026): Mendwell timed out in Compare while the person read the
// "Contact another site?" card. Time spent deciding is the person's, not the site's.
test("time on the consent card doesn't count toward the deadline", async () => {
  let engine;
  const r = await runLiveTest(URL_GOOD, {
    createEngine: async () =>
      (engine = fakeEngine({
        invoke: async () => {
          await engine.onConsent({ kind: "network", peerLabel: "Partner", peerOrigin: "partner.example" });
          await new Promise((ok) => setTimeout(ok, 30));
          return { text: "done" };
        },
      })),
    deadlineMs: 120,
    ask: () => new Promise((ok) => setTimeout(() => ok(true), 250)),
  });
  assert.equal(r.outcome, "passed", r.reason);
  assert.equal(r.reply, "done");
});
