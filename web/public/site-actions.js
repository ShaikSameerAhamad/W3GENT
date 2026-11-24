// W3GENT's own site actions. The runtime offers each one listed in the manifest's
// actions.agentTools to W3GENT's agents as a website_<name> tool. They read the same
// records the visual app shows, through W3GENT's own same-origin /api.
const object = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });

async function readApi(path) {
  try {
    const r = await fetch(path, { cache: "no-store", credentials: "same-origin" });
    const data = await r.json().catch(() => null);
    if (!r.ok) return { ok: false, reason: data?.reason || "request_failed_" + r.status };
    return data;
  } catch {
    return { ok: false, reason: "backend_unavailable" };
  }
}

export function registerActions(registry) {
  registry.register({
    name: "get_workspace_state",
    description: "Read this browser's W3GENT workspace: its id, when it was created, and how many activity entries it has. The data belongs to this browser only.",
    effect: "read",
    inputSchema: object(),
    execute: () => readApi("/api/workspace/state"),
  });
  registry.register({
    name: "list_activity",
    description: "List what has happened in this browser's W3GENT workspace, newest first (kind, time and redacted details).",
    effect: "read",
    inputSchema: object({ limit: { type: "integer", minimum: 1, maximum: 100, description: "How many entries to return (default 50)" } }),
    execute: ({ limit } = {}) => readApi("/api/activity" + (Number.isInteger(limit) ? "?limit=" + limit : "")),
  });
}
