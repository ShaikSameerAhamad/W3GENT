// W3GENT's own site actions. The runtime offers each one listed in the manifest's
// actions.agentTools to W3GENT's agents as a website_<name> tool. They read and change the same
// records the visual app shows, through W3GENT's own same-origin /api. Only save_connection,
// publish_share and revoke_share change anything; they are "irreversible", so the runtime asks
// the user first. Drafts (prepare_*) only read.
import { buildConnectionExport } from "./w3gent/export.js";
import { shuffleWithSeed, applyFilters, orderSeed } from "./w3gent/order.js";
import { chatSites } from "./w3gent/w3-sites.js";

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

// A partner's address from its name, as W3GENT's own network publishes it; an address passes through.
async function partnerOrigin(provider) {
  const text = String(provider || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\//i.test(text)) return text;
  const labels = (await api("/w3gent.network.json"))?.link_labels || {};
  const found = Object.entries(labels).find(([, name]) => String(name).toLowerCase() === text.toLowerCase());
  return found ? new URL(found[0]).origin : text;
}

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
    description: "Give the public links of the partner sites W3GENT's agents can consult, including the sites the person chose for the chat, to show the user with a partner's answer.",
    effect: "read",
    inputSchema: object(),
    execute: () => ({ ok: true, partners: [...PARTNERS, ...chatSites().map((s) => ({ name: s.name, network: s.url, link: new URL(s.url).origin + "/" }))] }),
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
  const watchInput = {
    capabilityId: CAP_ID,
    itemValue: { type: "string", minLength: 1, maxLength: 100, description: "The item to watch, by the feed's item key (for example a SKU)" },
    field: { type: "string", maxLength: 64, description: "A number field the provider declares as watchable, such as stock" },
    op: { type: "string", enum: ["gt", "gte", "equals", "lte", "lt"], description: "Comparison: gt >, gte >=, equals ==, lte <=, lt <" },
    value: { type: "number", description: "The number to compare with" },
    cadence: { type: "integer", enum: [60, 300, 900, 3600], description: "How often W3GENT's server checks, in seconds (at least the provider's minimum)" },
  };
  const watchRequired = ["capabilityId", "itemValue", "field", "op", "value", "cadence"];
  const watchBody = ({ capabilityId, itemValue, field, op, value, cadence }) => JSON.stringify({ capabilityId, itemValue, field, op, value, cadence });
  const validWatch = (id) => /^wat_[0-9a-f]{12}$/.test(String(id));
  registry.register({
    name: "list_watches",
    description: "List this workspace's watches: what each checks, its status (active, paused or withdrawn), the last value W3GENT's server saw and when, whether it is stale, and the follow-up action offered on a match. Also how many alerts are unseen.",
    effect: "read",
    inputSchema: object(),
    execute: async () => {
      const r = await api("/api/watches");
      if (!r?.ok) return r;
      return {
        ok: true,
        unread: Number(r.unread || 0),
        watches: (r.watches || []).map((w) => ({ id: w.id, describe: w.describe?.title, provider: w.provider?.name, status: w.status, lastValue: w.lastValue, lastCheckedAt: w.lastCheckedAt, stale: w.stale === true, followupAction: w.followupAction ?? null })),
      };
    },
  });
  registry.register({
    name: "prepare_watch",
    description: "Draft a watch on a feed a provider declares (from list_capabilities). Changes nothing: W3GENT's server reads the feed and says what would be checked, the current value, whether it is already true, and which action would be offered on a match. Show the draft; activate only when the user asks.",
    effect: "read",
    inputSchema: object(watchInput, watchRequired),
    execute: async (args) => (!validCap(args.capabilityId) ? { ok: false, reason: "invalid_capability_id" } : api("/api/watches/draft", { method: "POST", headers: { "content-type": "application/json" }, body: watchBody(args) })),
  });
  registry.register({
    name: "activate_watch",
    description: "Activate a watch after the user confirms. W3GENT's server then checks the provider's public feed on schedule, even with W3GENT closed, and alerts the user once when the condition becomes true. Only call it when the user asks to activate the watch.",
    effect: "irreversible",
    inputSchema: object(watchInput, watchRequired),
    execute: async (args) => {
      if (!validCap(args.capabilityId)) return { ok: false, reason: "invalid_capability_id" };
      const r = await api("/api/watches", { method: "POST", headers: { "content-type": "application/json" }, body: watchBody(args) });
      if (!r?.ok) return r;
      return { ok: true, watch: { id: r.watch.id, status: r.watch.status, describe: r.watch.describe?.title } };
    },
  });
  registry.register({
    name: "pause_watch",
    description: "Pause a watch after the user confirms: W3GENT stops checking it until it is resumed on the Watches page. Only call it when the user asks to pause it.",
    effect: "irreversible",
    inputSchema: object({ watchId: { type: "string", minLength: 16, maxLength: 16, description: "A watch id from list_watches, like wat_0123456789ab" } }, ["watchId"]),
    execute: async ({ watchId }) => {
      if (!validWatch(watchId)) return { ok: false, reason: "invalid_watch_id" };
      const r = await api(`/api/watches/${watchId}/pause`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      if (!r?.ok) return r;
      return { ok: true, watch: { id: r.watch.id, status: r.watch.status } };
    },
  });
  registry.register({
    name: "find_watchable",
    description: "What a provider lets people watch, from its own public declaration, whether or not the site is in this workspace: each watchable action, its items (with their key and current numbers), the numbers that can be watched and the allowed cadences. W3GENT's server reads it. Take the item key from here; never guess one.",
    effect: "read",
    inputSchema: object({ provider: { type: "string", maxLength: 200, description: "The shop's name (a partner of this site) or its address" } }, ["provider"]),
    execute: async ({ provider }) => api("/api/public/watchable?items=1&origin=" + encodeURIComponent(await partnerOrigin(provider))),
  });
  registry.register({
    name: "watch_provider",
    description: "Start a watch on a number a provider declares (from find_watchable), after the user confirms: W3GENT's server checks it even with W3GENT closed and alerts once. To be told when N units are back, use field stock, op gte, value N.",
    effect: "irreversible",
    inputSchema: object(
      {
        provider: { type: "string", maxLength: 200 },
        actionName: { type: "string", maxLength: 64 },
        item: { type: "string", maxLength: 100, description: "The item's key from find_watchable, such as a SKU" },
        field: { type: "string", maxLength: 64 },
        op: { type: "string", enum: ["gt", "gte", "equals", "lte", "lt"] },
        value: { type: "number" },
      },
      ["provider", "item", "field", "op", "value"],
    ),
    execute: async (args) => {
      const provider = await partnerOrigin(args.provider);
      const post = (path, cadence) => api(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...args, provider, cadence }) });
      // A draft first: a condition that is already true would be saved and never alert.
      let draft = null;
      let cadence = 60;
      // A provider may ask for slower checks than the quickest.
      for (cadence of [60, 300, 900, 3600]) {
        draft = await post("/api/watches/external/draft", cadence);
        if (draft?.reason !== "cadence_too_short") break;
      }
      if (!draft?.ok) return draft;
      const now = draft.draft?.current?.value;
      const met = { gt: now > args.value, gte: now >= args.value, equals: now === args.value, lte: now <= args.value, lt: now < args.value }[args.op];
      if (met) return { ok: true, started: false, alreadyTrue: true, currentValue: now, tell: "It is available now, so no watch was started. Say so and offer to book or reserve it." };
      const r = await post("/api/watches/external", cadence);
      if (!r?.ok) return r;
      return { ok: true, started: true, currentValue: now, watch: { id: r.watch.id, status: r.watch.status, describe: r.watch.describe?.title }, alreadyExisted: Boolean(r.existing), seeIt: "/app/watches" };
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
