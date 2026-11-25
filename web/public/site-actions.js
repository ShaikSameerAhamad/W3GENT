// W3GENT's own site actions. The runtime offers each one listed in the manifest's
// actions.agentTools to W3GENT's agents as a website_<name> tool. They read and change the same
// records the visual app shows, through W3GENT's own same-origin /api. Only save_connection,
// publish_share and revoke_share change anything; they are "irreversible", so the runtime asks
// the user first. Drafts (prepare_*) only read.
import { buildConnectionExport } from "./w3gent/export.js";
import { shuffleWithSeed, applyFilters, orderSeed } from "./w3gent/order.js";

const object = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const PARTNERS = [
  { name: "VoltParts", network: "https://voltparts-agentic.vercel.app/parts_supply", link: "https://voltparts-agentic.vercel.app/" },
  { name: "Mendwell", network: "https://mendwell-agentic.vercel.app/repair_service", link: "https://mendwell-agentic.vercel.app/" },
];
// The runtime's schema check has no "pattern" keyword, so the id format is checked in code.
const SITE_ID = { type: "string", minLength: 17, maxLength: 17, description: "A site id from list_sites, like site_0123456789ab" };
const validId = (id) => /^site_[0-9a-f]{12}$/.test(String(id));
const badId = { ok: false, reason: "invalid_site_id" };
const CAP_ID = { type: "string", minLength: 16, maxLength: 16, description: "A capability id from list_capabilities, like cap_0123456789ab" };
const SHARE_ID = { type: "string", minLength: 16, maxLength: 16, description: "A share id returned by publish_share, like shr_0123456789ab" };
const HOSTS = { type: "array", maxItems: 20, items: { type: "string", maxLength: 200 }, description: 'Host pages that may embed it, exact origins like https://example.com, or ["*"] for any site (reads only, when the provider allows it); [] for a full-page link only' };
const validCap = (id) => /^cap_[0-9a-f]{12}$/.test(String(id));
const validShare = (id) => /^shr_[0-9a-f]{12}$/.test(String(id));
const hostsOf = (list) => (Array.isArray(list) && list.length === 1 && list[0] === "*" ? "*" : Array.isArray(list) ? list.map(String) : []);
const here = () => globalThis.location?.origin || "https://w3gent.vercel.app";
// The Worker's own rule, checked ahead so a draft says what publishing would answer.
function shareRefusal(cap, hosts) {
  if (cap.reuse === "none") return "reuse_not_allowed";
  const write = cap.effect !== "read";
  if (hosts === "*") return write || cap.embedOrigins !== "*" ? "origin_not_allowed" : null;
  if (write && !hosts.length) return "origin_not_allowed";
  if (cap.embedOrigins !== "*" && !hosts.every((h) => cap.embedOrigins.includes(h))) return "origin_not_allowed";
  return null;
}
const siteSummary = (s) => ({ id: s.id, networkName: s.networkName, networkUrl: s.networkUrl, origin: s.origin, status: s.status });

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
    // A summary: agents get what they need to answer, not whole snapshots (Plan 2 minor #12).
    execute: async () => {
      const r = await api("/api/sites");
      if (!r?.ok) return r;
      return { ok: true, sites: (r.sites || []).map(siteSummary) };
    },
  });
  registry.register({
    name: "inspect_site",
    description: "Read one imported site: its declared agents, links, partner networks and website actions as this browser observed them, its latest live tests and its connections.",
    effect: "read",
    inputSchema: object({ siteId: SITE_ID }, ["siteId"]),
    execute: async ({ siteId }) => {
      if (!validId(siteId)) return badId;
      const r = await api("/api/sites/" + siteId);
      if (!r?.ok) return r;
      const s = r.site.snapshot || {};
      const last = (r.tests || [])[0];
      return {
        ok: true,
        site: { ...siteSummary(r.site), agents: (s.agents || []).map((a) => a.name), peers: s.peers || [], actions: s.actions || [] },
        lastTest: last ? { outcome: last.outcome, reason: last.reason ?? null } : null,
        connections: r.connections || [],
      };
    },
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
    name: "search_index",
    description: "Search W3GENT's open index of agentic websites (the official directory plus sites listed by their verified owners). There is no ranking: results come in this visitor's own shuffled order. Optional: text to match names and descriptions, source (directory or listed), limit (at most 20).",
    effect: "read",
    inputSchema: object({
      text: { type: "string", maxLength: 100, description: "Words to look for in names, descriptions and addresses" },
      source: { type: "string", enum: ["directory", "listed"], description: "Only entries from this source" },
      limit: { type: "integer", minimum: 1, maximum: 20, description: "How many entries to return (default 20)" },
    }),
    execute: async ({ text, source, limit } = {}) => {
      const r = await api("/api/index");
      if (!Array.isArray(r?.entries)) return { ok: false, reason: r?.reason || "index_unavailable" };
      const ordered = applyFilters(shuffleWithSeed(r.entries, orderSeed()), { text, source });
      const n = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 20) : 20;
      return {
        ok: true,
        entries: ordered.slice(0, n).map((e) => ({ name: e.name, url: e.url, networkUrl: (e.networkUrls || [])[0] || null, description: e.description, sources: e.sources, ownerVerified: e.ownerVerified === true })),
      };
    },
  });
  registry.register({
    name: "list_capabilities",
    description: "List the capabilities W3GENT has read from imported sites: each action a site's bridge shares, its effect (read, write or irreversible), whether its provider allows reusing it (reuse: none, read or write), where it may be embedded, why (basis), and whether this workspace verified it runs the site.",
    effect: "read",
    inputSchema: object(),
    execute: async () => {
      const [c, s] = await Promise.all([api("/api/capabilities"), api("/api/sites")]);
      if (!c?.ok) return c;
      const names = Object.fromEntries((s?.sites || []).map((x) => [x.id, x.networkName]));
      return {
        ok: true,
        capabilities: (c.capabilities || []).map((x) => ({ id: x.id, site: names[x.siteId] || x.siteId, actionName: x.actionName, effect: x.effect, reuse: x.reuse, basis: x.basis, embedOrigins: x.embedOrigins, siteVerified: x.siteVerified === true })),
      };
    },
  });
  registry.register({
    name: "prepare_share",
    description: "Draft a share link (and embed) of one capability for the given host pages. Changes nothing: it says whether the provider's declaration allows it and what would be published. Show the draft to the user; publish only when they ask.",
    effect: "read",
    inputSchema: object({ capabilityId: CAP_ID, embedOrigins: HOSTS }, ["capabilityId", "embedOrigins"]),
    execute: async ({ capabilityId, embedOrigins }) => {
      if (!validCap(capabilityId)) return { ok: false, reason: "invalid_capability_id" };
      const r = await api("/api/capabilities");
      if (!r?.ok) return r;
      const cap = (r.capabilities || []).find((x) => x.id === capabilityId);
      if (!cap) return { ok: false, reason: "capability_not_found" };
      const hosts = hostsOf(embedOrigins);
      const reason = shareRefusal(cap, hosts);
      return {
        ok: true,
        draft: {
          capability: { id: cap.id, actionName: cap.actionName, effect: cap.effect, provider: cap.providerName },
          hosts,
          allowed: !reason,
          ...(reason ? { reason } : {}),
          embedCodePreview: `<div data-w3gent-embed="(the share's token, after publishing)"></div><script src="${here()}/embed.js" async></script>`,
        },
      };
    },
  });
  registry.register({
    name: "publish_share",
    description: "Publish a share of one capability after the user confirms: anyone with its link can use it, embedded only on the given host pages. Writes still open the provider's own window. Only call it when the user asks to publish.",
    effect: "irreversible",
    inputSchema: object({ capabilityId: CAP_ID, embedOrigins: HOSTS }, ["capabilityId", "embedOrigins"]),
    execute: async ({ capabilityId, embedOrigins }) => {
      if (!validCap(capabilityId)) return { ok: false, reason: "invalid_capability_id" };
      const r = await api(`/api/capabilities/${capabilityId}/shares`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ embedOrigins: hostsOf(embedOrigins), args: {} }) });
      if (!r?.ok) return r;
      return { ok: true, share: { id: r.share.id, link: `${here()}/embed/${r.share.token}`, status: r.share.status } };
    },
  });
  registry.register({
    name: "revoke_share",
    description: "Revoke a share after the user confirms: its link and embeds stop working everywhere, for good. Only call it when the user asks to revoke.",
    effect: "irreversible",
    inputSchema: object({ shareId: SHARE_ID }, ["shareId"]),
    execute: async ({ shareId }) => {
      if (!validShare(shareId)) return { ok: false, reason: "invalid_share_id" };
      const r = await api(`/api/shares/${shareId}/revoke`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      if (!r?.ok) return r;
      return { ok: true, share: { id: r.share.id, status: r.share.status } };
    },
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
