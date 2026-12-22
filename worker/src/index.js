// w3gent-api: W3GENT's backend. Reached only through the site's own /api proxy,
// which adds the backend key and the browser's workspace secret.
import { watchableCheckRoute, feedFieldsRoute } from "./watchable-routes.js";
import { json, err } from "./http.js";
import { safeEqual } from "./crypto.js";
import { validSecret, ensureWorkspace, resolveWorkspace } from "./workspace.js";
import { recordActivity, listActivity, clampLimit, verifyChain, exportActivity } from "./activity.js";
import { handleChat, handleModels } from "./llm.js";
import { hit, utcDay, purgeOld } from "./limits.js";
import { agentRoute } from "./agent-routes.js";
import { waitDoorRoute } from "./wait-door.js";
import { pruneChecks } from "./agent-tools.js";
import { hashId } from "./crypto.js";
import { sitesRoute, siteCounts, forgetSites } from "./sites.js";
import { kitRoute } from "./kit.js";
import { hookReportRoute } from "./hook.js";
import { trustRoute } from "./trust.js";
import { reportRoute, sharesRoute } from "./reports.js";
import { directoryRoute, nandaSearchRoute } from "./discovery.js";
import { listingsRoute, indexRoute, recheckListings, expireHiddenListings } from "./listings.js";
import { capabilitiesRoute } from "./capabilities.js";
import { capabilitySharesRoute, embedViewRoute, embedEventRoute } from "./shares.js";
import { widgetsRoute, isWidgetToken, widgetViewRoute, widgetEventRoute } from "./widgets.js";
import { pushRoute, pushKeyRoute } from "./push.js";
import { watchesRoute, publicWatchableRoute } from "./watches.js";
import { dashboardRoute, publicDashboardRoute } from "./dashboards.js";
import { demandRoute, publicDemandRoute } from "./demand.js";
import { receiptsRoute } from "./receipts.js";
import { analyticsRoute } from "./calls.js";
import { inboxRoute } from "./inbox.js";
import { bump } from "./stats.js";
import { runWatches, recheckWatchDeclarations } from "./watch-run.js";
import { runEventFeeds, syncEventFeeds, pruneEvents } from "./events-run.js";
import { eventsAuthRoute, forgetEvents } from "./events-auth.js";
import { oauthWorkspaceRoute } from "./oauth.js";
import { sendWebhooks } from "./events-webhooks.js";
import { runOwnerPass } from "./owner-pass.js";
import { changedRoute } from "./watch-changed.js";
import { packagesRoute, forgetPackages } from "./packages.js";
import { importSigningKey, signIndex, buildIndexContent, publicKeyPem, keyFingerprint } from "./signed-index.js";

export async function backendAuthorized(request, env) {
  const given = request.headers.get("x-demo-auth");
  return !!(given && env.BACKEND_KEY && (await safeEqual(given, env.BACKEND_KEY)));
}

const noWorkspace = () => err("workspace_cookie_missing", 401);

async function workspaceRoute(request, env, path, now) {
  const secret = request.headers.get("x-workspace-secret");
  if (!validSecret(secret)) return noWorkspace();
  const db = env.DB;
  if (request.method === "POST" && path === "/workspace/ensure") {
    // Only brand-new workspaces count against the per-IP daily limit; existing ones always resolve.
    if (!(await resolveWorkspace(db, secret, now))) {
      const day = utcDay(Date.parse(now));
      const ip = await hashId(env.BACKEND_KEY ?? "", request.headers.get("x-client-ip") || "unknown");
      if (!(await hit(db, "wsnew:" + day, ip, Number(env.WS_NEW_IP_DAY || 50), day)).ok) return err("workspace_limit", 429);
    }
    const ws = await ensureWorkspace(db, secret, now);
    if (ws.created) {
      await recordActivity(db, ws.id, "workspace.created", {}, now);
      await bump(db, now, "workspaces_new");
    }
    return json({ ok: true, workspaceId: ws.id, created: ws.created });
  }
  const ws = await resolveWorkspace(db, secret, now);
  if (!ws) return noWorkspace();
  if (request.method === "GET" && path === "/workspace/state") {
    const row = await db.prepare("SELECT COUNT(*) AS n FROM activity WHERE workspace_id=?").bind(ws.id).first();
    return json({ ok: true, workspace: ws, counts: { activity: Number(row.n), ...(await siteCounts(db, ws)) } });
  }
  if (request.method === "POST" && path === "/workspace/forget") {
    await db.batch([
      ...(await forgetSites(db, ws)),
      forgetPackages(db, ws),
      ...forgetEvents(db, ws),
      db.prepare("DELETE FROM activity WHERE workspace_id=?").bind(ws.id),
      db.prepare("DELETE FROM workspaces WHERE id=?").bind(ws.id),
    ]);
    return json({ ok: true });
  }
  // Compare runs in the browser; the Worker records only how many sites and how many answered.
  if (request.method === "POST" && path === "/activity/compare") {
    const b = await request.json().catch(() => null);
    const sites = Number.isInteger(b?.sites) ? b.sites : NaN;
    const passed = Number.isInteger(b?.passed) ? b.passed : NaN;
    if (!(sites >= 2 && sites <= 4 && passed >= 0 && passed <= sites)) return err("invalid_compare", 400);
    const day = utcDay(Date.parse(now));
    if (!(await hit(db, `wcompare:${day}`, ws.id, Number(env.WS_COMPARE_RUNS_DAY || 30), day)).ok) return err("rate_limited", 429);
    await recordActivity(db, ws.id, "compare.run", { sites, passed }, now);
    return json({ ok: true });
  }
  if (request.method === "GET" && path === "/activity/verify") return json(await verifyChain(db, ws.id));
  if (request.method === "GET" && path === "/activity/export") return json(await exportActivity(db, ws.id));
  if (request.method === "GET" && path === "/activity") {
    const limit = clampLimit(new URL(request.url).searchParams.get("limit"));
    return json({ ok: true, items: await listActivity(db, ws.id, limit) });
  }
  return (
    (await eventsAuthRoute(db, ws, request, path, now)) ??
    (await oauthWorkspaceRoute(db, ws, request, path, now)) ??
    (await waitDoorRoute(db, ws, request, path, now, env)) ??
    (await kitRoute(db, ws, request, path, now, env)) ??
    (await dashboardRoute(db, ws, request, path, now)) ??
    (await demandRoute(db, ws, request, path, now, env)) ??
    (await receiptsRoute(db, ws, request, path, now, env)) ??
    (await analyticsRoute(db, ws, request, path, now, env)) ??
    (await inboxRoute(db, ws, request, path, now)) ??
    (await trustRoute(db, ws, request, path, now, env)) ??
    (await listingsRoute(db, ws, request, path, now, env)) ??
    (await sharesRoute(db, ws, request, path, now, env)) ??
    (await capabilitiesRoute(db, ws, request, path, now, env)) ??
    (await capabilitySharesRoute(db, ws, request, path, now, env)) ??
    (await widgetsRoute(db, ws, request, path, now, env)) ??
    (await pushRoute(db, ws, request, path, now, env)) ??
    (await watchesRoute(db, ws, request, path, now, env)) ??
    (await packagesRoute(db, ws, request, path, now, env)) ??
    sitesRoute(db, ws, request, path, now, env)
  );
}

export default {
  async fetch(request, env, ctx) {
    try {
      const path = new URL(request.url).pathname;
      if (request.method === "GET" && path === "/health") return json({ ok: true, service: "w3gent-api" });
      if (!(await backendAuthorized(request, env))) return err("Unauthorized backend request.", 403);
      // Differentiator 7: W3GENT for other agents (MCP, A2A, check API, badge).
      if (path.startsWith("/public/agent/")) return await agentRoute(request, env, path, new Date().toISOString());
      if (path === "/llm/v1/models" && request.method === "GET") return handleModels(env);
      if (path === "/llm/v1/chat/completions" && request.method === "POST") return handleChat(request, env);
      if (path === "/directory" && request.method === "GET") return directoryRoute();
      if (path === "/nanda/search" && request.method === "GET") return nandaSearchRoute(request);
      if (path === "/index" && request.method === "GET") return indexRoute(env.DB);
      if (path === "/push/key" && request.method === "GET") return pushKeyRoute(env);
      // Differentiator 3: the public half of the key that signs callbacks to calling sites.
      if (path === "/events/key" && request.method === "GET") {
        if (!env.CALLBACK_SIGNING_JWK) return err("events_unavailable", 503);
        const key = await importSigningKey(env.CALLBACK_SIGNING_JWK);
        return new Response(publicKeyPem(key.raw), { headers: { "content-type": "application/x-pem-file", "x-key-fingerprint": await keyFingerprint(key.raw) } });
      }
      // Plan 7b: W3GENT's signed agent index and its public key (public).
      if ((path === "/index/agents" || path === "/index/agents/key") && request.method === "GET") {
        if (!env.INDEX_SIGNING_JWK) return err("index_unavailable", 503);
        const key = await importSigningKey(env.INDEX_SIGNING_JWK);
        if (path === "/index/agents/key") return new Response(publicKeyPem(key.raw), { headers: { "content-type": "application/x-pem-file", "x-key-fingerprint": await keyFingerprint(key.raw) } });
        return json(await signIndex(await buildIndexContent(env.DB, new Date().toISOString()), key));
      }
      if (path.startsWith("/public/dashboards/")) return (await publicDashboardRoute(env.DB, request, path, env, new Date().toISOString())) ?? err("not_found", 404);
      if (path === "/public/calls" && request.method === "POST") return hookReportRoute(env.DB, request, env, new Date().toISOString());
      if (path === "/public/changed" && request.method === "POST") return changedRoute(env.DB, request, env, new Date().toISOString(), ctx?.waitUntil ? { waitUntil: (p) => ctx.waitUntil(p) } : {});
      if (path === "/public/demand" && request.method === "GET") return publicDemandRoute(env.DB, request, env, new Date().toISOString());
      if (path === "/public/watchable" && request.method === "GET") return publicWatchableRoute(env.DB, request, env, new Date().toISOString());
      if (path === "/public/watchable-check" && request.method === "GET") return watchableCheckRoute(env.DB, request, env, new Date().toISOString());
      if (path === "/public/feed-fields" && request.method === "GET") return feedFieldsRoute(env.DB, request, env, new Date().toISOString());
      const embed = path.match(/^\/embeds\/([^/]+)(\/events)?$/);
      if (embed && !embed[2] && request.method === "GET") return (await isWidgetToken(env.DB, embed[1])) ? widgetViewRoute(env.DB, embed[1], new Date().toISOString(), env) : embedViewRoute(env.DB, embed[1], new Date().toISOString(), env);
      if (embed && embed[2] && request.method === "POST") return (await isWidgetToken(env.DB, embed[1])) ? widgetEventRoute(env.DB, embed[1], request, new Date().toISOString(), env) : embedEventRoute(env.DB, embed[1], request, new Date().toISOString(), env);
      const report = request.method === "GET" && path.match(/^\/reports\/([^/]+)$/);
      if (report) return reportRoute(env.DB, report[1]);
      const now = new Date().toISOString();
      if (path.startsWith("/workspace/") || path.startsWith("/events/") || path === "/activity" || path.startsWith("/activity/") || path.startsWith("/sites") || path.startsWith("/connections") || path.startsWith("/tests/") || path === "/capabilities" || path.startsWith("/capabilities/") || path === "/shares" || path.startsWith("/shares/") || path === "/widgets" || path.startsWith("/widgets/") || path === "/action-attempts" || path.startsWith("/push/") || path === "/watches" || path === "/watch-pairs" || path.startsWith("/watches/") || path === "/packages" || path.startsWith("/packages/") || path === "/receipts" || path.startsWith("/receipts/") || path === "/inbox" || path.startsWith("/inbox/") || path === "/stats/step") {
        const res = await workspaceRoute(request, env, path, now);
        if (res) return res;
      }
      return err("Unknown API endpoint.", 404);
    } catch (e) {
      console.error(e);
      return err("Internal API error.", 500);
    }
  },
  // Cron Triggers: every minute, the due watches and the push queue; daily, the public listings
  // whose check is oldest, the watched sites' declarations, and long-hidden listings.
  async scheduled(event, env, ctx) {
    const at = Number.isFinite(event?.scheduledTime) ? new Date(event.scheduledTime) : new Date();
    const now = at.toISOString();
    const log = (what) => (e) => console.error(what + " stopped:", String(e?.message || e).slice(0, 200));
    if (event?.cron === "* * * * *") {
      ctx.waitUntil(runWatches(env.DB, env, now).catch(log("watch run")));
      ctx.waitUntil(
        runEventFeeds(env.DB, env, now)
          .catch(log("event feeds"))
          // Its own clock: the feed run before it may have taken most of a minute, and claims count from now.
          .then(() => sendWebhooks(env.DB, env, new Date().toISOString()))
          .catch(log("webhooks")),
      );
      return;
    }
    // Hourly, on its own trigger (an hourly cron gets the longer wall-clock limit): the owner pass.
    if (event?.cron === "47 * * * *") {
      ctx.waitUntil(runOwnerPass(env.DB, env, now).catch(log("owner pass")));
      ctx.waitUntil(syncEventFeeds(env.DB, env, now, { max: 3 }).catch(log("event feed sync")));
      return;
    }
    ctx.waitUntil(
      (async () => {
        await recheckListings(env.DB, env, now).catch(log("listing recheck"));
        await recheckWatchDeclarations(env.DB, env, now).catch(log("watch declaration recheck"));
        await expireHiddenListings(env.DB, now).catch(log("listing expiry"));
        await pruneChecks(env.DB, now).catch(log("site check expiry"));
        await purgeOld(env.DB, Date.parse(now)).catch(log("counter expiry"));
        await syncEventFeeds(env.DB, env, now).catch(log("event feed sync"));
        await pruneEvents(env.DB, now).catch(log("event expiry"));
      })(),
    );
  },
};
