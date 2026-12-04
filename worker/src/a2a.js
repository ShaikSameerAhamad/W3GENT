// W3GENT over A2A 1.0 (differentiator 7), JSON-RPC binding. The same four abilities as MCP, run by
// fixed code with no model. Every SendMessage is answered with a Message; no Task is ever created.
import { TOOLS, runTool } from "./agent-tools.js";
import { respond, failure, success, originOk, readRpc } from "./rpc.js";

const HELP = "W3GENT answers: search <words> · check <site address> · watchable <provider origin>. Or send a data part { \"skill\": \"search_sites\" | \"check_site\" | \"list_watchable\" | \"start_watch\", \"input\": { … } }.";
const EXAMPLES = {
  search_sites: ["search pizza"],
  check_site: ["check https://voltparts-agentic.vercel.app"],
  list_watchable: ["watchable https://voltparts-agentic.vercel.app"],
  start_watch: ['{"skill":"start_watch","input":{"site":"https://voltparts-agentic.vercel.app","item":"BAT-PXL7A-01","field":"stock","op":"gt","value":0}}'],
};
const TAGS = { search_sites: ["agentic web", "search"], check_site: ["agentic web", "check"], list_watchable: ["watch", "feeds"], start_watch: ["watch", "human confirmation"] };

export const agentCard = (origin) => ({
  name: "W3GENT",
  description: "The agentic web engine: search agentic websites, check their public agent files, see what they let people watch, and prepare a watch for a person to confirm. Fixed answers, no model, no login.",
  supportedInterfaces: [{ url: origin + "/a2a", protocolBinding: "JSONRPC", protocolVersion: "1.0" }],
  provider: { organization: "W3GENT", url: origin },
  version: "1.0.0",
  documentationUrl: origin + "/app/docs#agents",
  capabilities: { streaming: false, pushNotifications: false },
  defaultInputModes: ["text/plain", "application/json"],
  defaultOutputModes: ["text/plain", "application/json"],
  skills: TOOLS.map((t) => ({ id: t.name, name: t.title, description: t.description, tags: TAGS[t.name], examples: EXAMPLES[t.name] })),
});

const ERRORS = {
  TASK_NOT_FOUND: [-32001, "Task not found"],
  PUSH_NOTIFICATION_NOT_SUPPORTED: [-32003, "Push notifications are not supported"],
  UNSUPPORTED_OPERATION: [-32004, "This operation is not supported"],
  CONTENT_TYPE_NOT_SUPPORTED: [-32005, "Only text and data parts are supported"],
  VERSION_NOT_SUPPORTED: [-32009, "Only A2A 1.0 is supported"],
};
const a2aError = (id, reason) => respond(failure(id, ERRORS[reason][0], ERRORS[reason][1], [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason, domain: "a2a-protocol.org" }]));
const invalid = (id, field, description) => respond(failure(id, -32602, "Invalid parameters", [{ "@type": "type.googleapis.com/google.rpc.BadRequest", fieldViolations: [{ field, description }] }]));

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// The skill and input a message asks for: a data part first, else three plain-words commands.
function asked(parts) {
  const data = parts.find((p) => isObj(p.data) && typeof p.data.skill === "string")?.data;
  if (data) return { skill: data.skill, input: data.input ?? {} };
  const [, word, rest = ""] = parts.map((p) => p.text ?? "").join(" ").trim().match(/^(\S+)\s*([\s\S]*)$/) ?? [];
  const arg = rest.trim();
  if (word?.toLowerCase() === "search") return { skill: "search_sites", input: { text: arg } };
  if (word?.toLowerCase() === "check" && arg) return { skill: "check_site", input: { site: arg } };
  if (word?.toLowerCase() === "watchable" && arg) return { skill: "list_watchable", input: { site: arg } };
  return null;
}

function summary(skill, out) {
  if (!out.ok) return `W3GENT couldn't do that: ${out.reason}.`;
  if (skill === "search_sites") return out.sites.length ? `${out.total} site(s) found: ${out.sites.map((s) => `${s.name} (${s.url})`).join("; ")}. Names are the sites' own words.` : "No sites matched.";
  if (skill === "check_site") return `${out.site}: W3GENT's file check ${out.passed ? "passed" : "failed"} on ${out.checkedAt.slice(0, 10)}. ${out.note}`;
  if (skill === "list_watchable") return out.provider ? `${out.provider.origin} lets people watch: ${out.feeds.map((f) => `${f.action} (${f.fields.join(", ")})`).join("; ") || "nothing yet"}.` : "That site declares nothing to watch.";
  return `Nothing is watched yet. Give this link to the person: ${out.url}`;
}

async function sendMessage(id, params, ctx) {
  const m = params.message;
  if (!isObj(m)) return invalid(id, "message", "A message is required");
  if (typeof m.messageId !== "string" || !m.messageId) return invalid(id, "message.messageId", "A messageId is required");
  if (m.role !== "ROLE_USER") return invalid(id, "message.role", "The role must be ROLE_USER");
  if (!Array.isArray(m.parts) || !m.parts.length || !m.parts.every(isObj)) return invalid(id, "message.parts", "At least one part is required");
  if (!m.parts.every((p) => typeof p.text === "string" || p.data !== undefined)) return a2aError(id, "CONTENT_TYPE_NOT_SUPPORTED");
  if (m.taskId !== undefined) return a2aError(id, "TASK_NOT_FOUND");
  const want = asked(m.parts);
  // Plain words never start a watch: only an explicit data part does.
  const known = want && TOOLS.some((t) => t.name === want.skill);
  const out = known ? await runTool(want.skill, want.input, ctx) : { ok: false, reason: "not_understood" };
  const text = known ? summary(want.skill, out) : HELP;
  const contextId = typeof m.contextId === "string" && m.contextId.length <= 200 && m.contextId ? m.contextId : crypto.randomUUID();
  return respond(success(id, { message: { messageId: crypto.randomUUID(), contextId, role: "ROLE_AGENT", parts: [{ text }, { data: out, mediaType: "application/json" }] } }));
}

async function run({ msg, id, params }, ctx) {
  if (msg.method === "SendMessage") return sendMessage(id, params, ctx);
  if (msg.method === "GetTask" || msg.method === "CancelTask") return a2aError(id, "TASK_NOT_FOUND");
  if (msg.method === "ListTasks") {
    const pageSize = params.pageSize ?? 50;
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) return invalid(id, "pageSize", "Between 1 and 100");
    return respond(success(id, { tasks: [], nextPageToken: "", pageSize, totalSize: 0 }));
  }
  if (["SendStreamingMessage", "SubscribeToTask", "GetExtendedAgentCard"].includes(msg.method)) return a2aError(id, "UNSUPPORTED_OPERATION");
  if (/^(Create|Get|List|Delete)TaskPushNotificationConfigs?$/.test(msg.method)) return a2aError(id, "PUSH_NOTIFICATION_NOT_SUPPORTED");
  return respond(failure(id, -32601, "Method not found"));
}

export async function handleA2a(request, ctx) {
  if (!originOk(request)) return respond(failure(null, -32600, "Origin not allowed"), 403);
  if (request.method === "OPTIONS") return respond(null, 204);
  if (request.method !== "POST") return respond(failure(null, -32600, "Use POST"), 405, { allow: "POST, OPTIONS" });
  const read = await readRpc(request);
  if (read.refuse) return read.refuse;
  if (read.id === undefined) return respond(null, 202);
  const version = request.headers.get("a2a-version");
  if (version && !/^1\.0(\.\d+)?$/.test(version)) return a2aError(read.id, "VERSION_NOT_SUPPORTED");
  try {
    return await run(read, ctx);
  } catch (e) {
    console.error("a2a failed:", String(e?.message || e).slice(0, 200));
    return respond(failure(read.id, -32603, "Internal error"));
  }
}
