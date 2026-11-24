// W3GENT's own site actions. The runtime offers each one listed in the manifest's
// actions.agentTools to W3GENT's agents as a website_<name> tool. They read and change the same
// records the visual app shows, through W3GENT's own same-origin /api. Only save_connection
// changes anything, and it is "irreversible" so the runtime asks the user first.
import { buildConnectionExport } from "./w3gent/export.js";

const object = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const PARTNERS = [
  { name: "VoltParts", network: "https://voltparts-agentic.vercel.app/parts_supply", link: "https://voltparts-agentic.vercel.app/" },
  { name: "Mendwell", network: "https://mendwell-agentic.vercel.app/repair_service", link: "https://mendwell-agentic.vercel.app/" },
];
// The runtime's schema check has no "pattern" keyword, so the id format is checked in code.
const SITE_ID = { type: "string", minLength: 17, maxLength: 17, description: "A site id from list_sites, like site_0123456789ab" };
const validId = (id) => /^site_[0-9a-f]{12}$/.test(String(id));
const badId = { ok: false, reason: "invalid_site_id" };

async function api(path, init) {
  try {
    const r = await fetch(path, { cache: "no-store", credentials: "same-origin", ...init });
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
    description: "Read this browser's W3GENT workspace: its id, when it was created, and how many activity entries, sites, live tests and connections it has. The data belongs to this browser only.",
    effect: "read",
    inputSchema: object(),
    execute: () => api("/api/workspace/state"),
  });
  registry.register({
    name: "list_activity",
    description: "List what has happened in this browser's W3GENT workspace, newest first (kind, time and redacted details).",
    effect: "read",
    inputSchema: object({ limit: { type: "integer", minimum: 1, maximum: 100, description: "How many entries to return (default 50)" } }),
    execute: ({ limit } = {}) => api("/api/activity" + (Number.isInteger(limit) ? "?limit=" + limit : "")),
  });
  registry.register({
    name: "list_sites",
    description: "List the agentic sites imported into this workspace: id, network URL, origin, network name and status (declared = imported, never tested; tested = last live test passed; failed = last live test failed).",
    effect: "read",
    inputSchema: object(),
    execute: () => api("/api/sites"),
  });
  registry.register({
    name: "inspect_site",
    description: "Read one imported site: its declared agents, links, partner networks and website actions as this browser observed them, its latest live tests and its connections.",
    effect: "read",
    inputSchema: object({ siteId: SITE_ID }, ["siteId"]),
    execute: ({ siteId }) => (validId(siteId) ? api("/api/sites/" + siteId) : badId),
  });
  registry.register({
    name: "list_connections",
    description: "List saved connections between imported sites (which site may call which).",
    effect: "read",
    inputSchema: object(),
    execute: () => api("/api/connections"),
  });
  registry.register({
    name: "prepare_connection",
    description: "Draft a connection so the first site may call the second: returns the links.json entry, allowed_peers line and tool reference to paste into the first site. Changes nothing.",
    effect: "read",
    inputSchema: object({ fromSiteId: SITE_ID, toSiteId: SITE_ID }, ["fromSiteId", "toSiteId"]),
    execute: async ({ fromSiteId, toSiteId }) => {
      if (!validId(fromSiteId) || !validId(toSiteId)) return badId;
      const [from, to] = await Promise.all([api("/api/sites/" + fromSiteId), api("/api/sites/" + toSiteId)]);
      if (!from?.ok || !to?.ok) return { ok: false, reason: (!from?.ok ? from : to)?.reason || "not_found" };
      const exp = buildConnectionExport(
        { networkName: from.site.networkName, origin: from.site.origin },
        { networkUrl: to.site.networkUrl, origin: to.site.origin, networkName: to.site.networkName, label: to.site.snapshot?.name || to.site.networkName },
      );
      return { ok: true, draft: { from: from.site.networkUrl, to: to.site.networkUrl, export: exp } };
    },
  });
  registry.register({
    name: "get_partner_links",
    description: "Give the public links of the partner sites W3GENT's agents can consult, to show the user with a partner's answer.",
    effect: "read",
    inputSchema: object(),
    execute: () => ({ ok: true, partners: PARTNERS }),
  });
  registry.register({
    name: "save_connection",
    description: "Save a connection between two imported sites after the user confirms. Only call it when the user asks to save the connection.",
    effect: "irreversible",
    inputSchema: object({ fromSiteId: SITE_ID, toSiteId: SITE_ID }, ["fromSiteId", "toSiteId"]),
    execute: ({ fromSiteId, toSiteId }) =>
      !validId(fromSiteId) || !validId(toSiteId) ? badId : api("/api/connections", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fromSiteId, toSiteId }) }),
  });
}
