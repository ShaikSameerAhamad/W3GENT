// Differentiator 7: A2A 1.0, JSON-RPC binding. Direct messages only; no tasks are ever created.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { handleA2a, agentCard } from "../src/a2a.js";
import { env, ctx, fakeWeb, restoreFetch, watchArgs } from "./agent-helpers.mjs";

afterEach(restoreFetch);

const send = async (body, headers = {}, method = "POST") => {
  const res = await handleA2a(new Request("https://worker.test/public/agent/a2a", { method, headers, ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }) }), ctx(env()));
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
};
const rpc = (method, params = {}) => ({ jsonrpc: "2.0", id: 7, method, params });
const say = (parts, extra = {}) => send(rpc("SendMessage", { message: { messageId: "m1", role: "ROLE_USER", parts, ...extra } }), { "a2a-version": "1.0" });
const reply = (r) => r.json.result.message;
const data = (r) => reply(r).parts.find((p) => p.data !== undefined)?.data;

test("the Agent Card names the real endpoint, four skills and nothing it can't do", () => {
  const card = agentCard("https://w3gent.vercel.app");
  for (const k of ["name", "description", "supportedInterfaces", "version", "capabilities", "defaultInputModes", "defaultOutputModes", "skills"]) assert.ok(card[k], k);
  assert.deepEqual(card.supportedInterfaces, [{ url: "https://w3gent.vercel.app/a2a", protocolBinding: "JSONRPC", protocolVersion: "1.0" }]);
  assert.deepEqual(card.capabilities, { streaming: false, pushNotifications: false });
  assert.deepEqual(card.skills.map((s) => s.id), ["search_sites", "check_site", "list_watchable", "start_watch"]);
  for (const s of card.skills) assert.ok(s.name && s.description && s.tags.length, s.id);
});

test("a data part runs a skill and answers with one agent message", async () => {
  fakeWeb();
  const r = await say([{ data: { skill: "search_sites", input: { text: "boat" } } }], { contextId: "ctx-1" });
  assert.equal(r.status, 200);
  const m = reply(r);
  assert.equal(m.role, "ROLE_AGENT");
  assert.equal(m.contextId, "ctx-1");
  assert.ok(m.messageId && m.taskId === undefined);
  assert.equal(r.json.result.task, undefined);
  assert.equal(data(r).sites[0].name, "Harbor Boats");
  assert.match(m.parts[0].text, /Harbor Boats/);
});

test("plain words work for search, check and watchable, never for start_watch", async () => {
  fakeWeb();
  assert.equal(data(await say([{ text: "search pizza" }])).sites[0].name, "Pizza Place");
  assert.equal(data(await say([{ text: "check https://shop.example" }])).passed, true);
  assert.equal(data(await say([{ text: "watchable https://voltparts-agentic.vercel.app" }])).basis, "declared");
  for (const text of ["start_watch something", "hello", "please reserve a part"]) {
    const r = await say([{ text }]);
    assert.equal(data(r).ok, false, text);
    assert.match(reply(r).parts[0].text, /search <words>/);
    assert.ok(reply(r).contextId);
  }
});

test("start_watch by data part gives the link and says nothing was created", async () => {
  fakeWeb();
  const r = await say([{ data: { skill: "start_watch", input: watchArgs() } }]);
  assert.equal(data(r).created, false);
  assert.match(reply(r).parts[0].text, /https:\/\/w3gent\.vercel\.app\/watch\?/);
});

test("a refusal is a message with the reason, not a crash", async () => {
  const r = await say([{ data: { skill: "check_site", input: { site: "https://10.0.0.1" } } }]);
  assert.equal(data(r).reason, "invalid_site");
  assert.match(reply(r).parts[0].text, /invalid_site/);
});

test("bad messages get the standard codes with ErrorInfo", async () => {
  const code = async (r) => (await r).json.error.code;
  assert.equal(await code(send(rpc("SendMessage", {}))), -32602);
  assert.equal(await code(say([])), -32602);
  assert.equal(await code(say([{ text: "x" }], { messageId: "" })), -32602);
  assert.equal(await code(say([{ text: "x" }], { role: "ROLE_AGENT" })), -32602);
  assert.equal(await code(say([{ url: "https://x.example/f" }])), -32005);
  assert.equal(await code(say([{ raw: "aGk=" }])), -32005);
  const task = await say([{ text: "x" }], { taskId: "t1" });
  assert.equal(task.json.error.code, -32001);
  assert.deepEqual(task.json.error.data[0], { "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "TASK_NOT_FOUND", domain: "a2a-protocol.org" });
});

test("task, streaming and push methods answer as a server without them", async () => {
  const expect = { GetTask: -32001, CancelTask: -32001, SendStreamingMessage: -32004, SubscribeToTask: -32004, GetExtendedAgentCard: -32004, CreateTaskPushNotificationConfig: -32003, GetTaskPushNotificationConfig: -32003, ListTaskPushNotificationConfigs: -32003, DeleteTaskPushNotificationConfig: -32003, "message/send": -32601 };
  for (const [method, code] of Object.entries(expect)) assert.equal((await send(rpc(method, { id: "x" }))).json.error.code, code, method);
  assert.deepEqual((await send(rpc("ListTasks"))).json.result, { tasks: [], nextPageToken: "", pageSize: 50, totalSize: 0 });
  assert.equal((await send(rpc("ListTasks", { pageSize: 500 }))).json.error.code, -32602);
});

test("versions and transport: 1.0 or none; others refused; POST only; origins checked", async () => {
  assert.equal((await send(rpc("ListTasks"), { "a2a-version": "0.3" })).json.error.code, -32009);
  assert.ok((await send(rpc("ListTasks"))).json.result);
  assert.equal((await send(undefined, {}, "GET")).status, 405);
  assert.equal((await send(undefined, {}, "OPTIONS")).status, 204);
  assert.equal((await send(rpc("ListTasks"), { origin: "null" })).status, 403);
  assert.equal((await send("{no")).json.error.code, -32700);
  assert.equal((await send([rpc("ListTasks")])).status, 400);
  assert.equal((await send({ jsonrpc: "2.0", method: "ListTasks" })).status, 202);
});
