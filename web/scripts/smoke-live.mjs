// Live checks against a deployed W3GENT. No writes except creating one empty workspace.
// Usage: node scripts/smoke-live.mjs [origin]   (default https://w3gent.vercel.app)
const origin = (process.argv[2] || "https://w3gent.vercel.app").replace(/\/$/, "");
let failed = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
  if (!ok) failed++;
};
const get = (path, init) => fetch(origin + path, { redirect: "manual", ...init });

for (const path of ["/agent-manifest.json", "/w3gent.network.json", "/links.json"]) {
  const r = await get(path);
  let json = false;
  try { await r.clone().json(); json = true; } catch {}
  check(`${path} 200 JSON with CORS *`, r.status === 200 && json && r.headers.get("access-control-allow-origin") === "*", `status ${r.status}`);
}
const network = await (await get("/w3gent.network.json")).json().catch(() => ({ tools: [] }));
const names = (network.tools || []).map((t) => t.name);
check("network has front_coordinator and three specialists", ["front_coordinator", "network_specialist", "capability_specialist", "watch_specialist"].every((n) => names.includes(n)), names.join(","));
const manifest = await (await get("/agent-manifest.json")).json().catch(() => ({}));
check("manifest router is this origin's free endpoint", manifest.llm_router?.base_url === origin + "/api/llm/v1", manifest.llm_router?.base_url);
check("/runtime/index.js 200", (await get("/runtime/index.js")).status === 200);
const models = await get("/api/llm/v1/models");
const modelList = await models.json().catch(() => ({}));
check("/api/llm/v1/models lists the free model", (modelList.data || []).some((m) => m.id === "nvidia/nemotron-3.5-super-vl-120b-a12b"), `status ${models.status}`);
const app = await get("/app");
check("/app 200 with frame-ancestors 'none'", app.status === 200 && (app.headers.get("content-security-policy") || "").includes("frame-ancestors 'none'"), `status ${app.status}`);
const ensure = await get("/api/workspace/ensure", { method: "POST", headers: { origin } });
const cookie = ensure.headers.get("set-cookie") || "";
check("ensure sets an httpOnly, Secure, SameSite=Lax w3g_ws cookie", ensure.status === 200 && /^w3g_ws=[A-Za-z0-9_-]{43};/.test(cookie) && /HttpOnly/.test(cookie) && /Secure/.test(cookie) && /SameSite=Lax/.test(cookie), `status ${ensure.status}`);
const spoof = await get("/api/workspace/state", { headers: { "x-workspace-secret": "A".repeat(43) } });
check("a spoofed workspace header without the cookie is refused", spoof.status === 401, `status ${spoof.status}`);
check("manifest allows both provider partners", JSON.stringify(manifest.allowed_peers) === JSON.stringify(["https://voltparts-agentic.vercel.app", "https://mendwell-agentic.vercel.app"]), JSON.stringify(manifest.allowed_peers));
const directory = await get("/api/directory");
const dir = await directory.json().catch(() => ({}));
check("/api/directory lists the official agentic websites", directory.status === 200 && (dir.entries || []).length >= 10, `${(dir.entries || []).length} entries`);
const nanda = await get("/api/nanda/search?q=agent");
const found = await nanda.json().catch(() => ({}));
if (nanda.status === 200) check("/api/nanda/search answers", Array.isArray(found.results), `${(found.results || []).length} results`);
else console.log(`WARN  /api/nanda/search  — ${found.reason || nanda.status} (a third-party service, not a W3GENT failure)`);
const unknownReport = await get("/api/reports/" + "x".repeat(43));
check("an unknown report link is 404", unknownReport.status === 404, `status ${unknownReport.status}`);
const index = await get("/index.json");
const indexBody = await index.json().catch(() => ({}));
check("/index.json 200 with CORS * and license CC0-1.0", index.status === 200 && index.headers.get("access-control-allow-origin") === "*" && indexBody.license === "CC0-1.0", `status ${index.status}, ${(indexBody.entries || []).length} entries`);

const unknownEmbed = await get("/embed/" + "x".repeat(43));
const embedCsp = unknownEmbed.headers.get("content-security-policy") || "";
check("/embed/<unknown> is 200 with frame-ancestors 'none' and noindex", unknownEmbed.status === 200 && embedCsp.includes("frame-ancestors 'none'") && unknownEmbed.headers.get("x-robots-tag") === "noindex", `status ${unknownEmbed.status}`);
const landing = await get("/");
const landingConnect = ((landing.headers.get("content-security-policy") || "").split(";").find((d) => d.trim().startsWith("connect-src")) || "").trim();
check("/ has no https: in connect-src", landing.status === 200 && landingConnect && !landingConnect.split(" ").includes("https:"), landingConnect);
const pushKey = await get("/api/push/key");
const pushKeyBody = await pushKey.json().catch(() => ({}));
check("/api/push/key 200 with a 65-byte key", pushKey.status === 200 && Buffer.from(String(pushKeyBody.publicKey || ""), "base64url").length === 65, `status ${pushKey.status}`);
const sw = await get("/sw.js");
check("/sw.js 200 no-cache", sw.status === 200 && (sw.headers.get("cache-control") || "").includes("no-cache"), `status ${sw.status}, ${sw.headers.get("cache-control")}`);
// Plan 7: being called by other sites.
const bridge = await (await get("/bridge/agent-manifest.json")).json().catch(() => ({}));
check("/bridge/agent-manifest.json names bridge-actions.js", bridge.actions?.module === "./bridge-actions.js", String(bridge.actions?.module));
const watchable = await get("/api/public/watchable?origin=" + encodeURIComponent("https://voltparts-agentic.vercel.app"));
const watchableBody = await watchable.json().catch(() => ({}));
check("/api/public/watchable lists VoltParts' get_part_availability", watchable.status === 200 && (watchableBody.feeds || []).some((f) => f.actionName === "get_part_availability"), `status ${watchable.status}, cache ${watchable.headers.get("cache-control")}`);
// Plan 7b: the signed agent index verifies with its published key (WebAgentica's transcript).
const pem = await (await get("/index.agents.pub.pem")).text().catch(() => "");
const der = Buffer.from(pem.replace(/-----[^-]+-----|\s/g, ""), "base64");
const rawKey = der.subarray(12);
check("/index.agents.pub.pem is a 32-byte Ed25519 key", der.length === 44 && der.subarray(0, 12).toString("hex") === "302a300506032b6570032100", `${der.length} bytes`);
const signed = await (await get("/index.agents.json")).json().catch(() => ({}));
const jcsOf = (v) => (v === null || typeof v !== "object" ? JSON.stringify(v) : Array.isArray(v) ? "[" + v.map(jcsOf).join(",") + "]" : "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + jcsOf(v[k])).join(",") + "}");
let indexOk = false;
try {
  const msg = Buffer.concat([Buffer.from("WebAgents signed document v0"), Buffer.from([0]), Buffer.from(signed.content_type), Buffer.from([0]), Buffer.from(jcsOf(signed.content))]);
  const key = await crypto.subtle.importKey("raw", rawKey, { name: "Ed25519" }, false, ["verify"]);
  indexOk = signed.format === "org.webagents:signed-document-v0" && (await crypto.subtle.verify({ name: "Ed25519" }, key, Buffer.from(signed.signature.value, "base64"), msg));
} catch {}
check("/index.agents.json verifies with /index.agents.pub.pem", indexOk, `version ${signed.content?.version}, ${(signed.content?.entries || []).length} entries`);
// O1: the owner workspace. Old links move; a public dashboard link that doesn't exist is a plain 404, never indexed.
const oldSites = await get("/app/sites");
check("/app/sites redirects permanently to /app", oldSites.status === 308 && (oldSites.headers.get("location") || "").endsWith("/app"), `status ${oldSites.status} → ${oldSites.headers.get("location")}`);
const oldSite = await get("/app/sites/site_000000000000");
check("/app/sites/<id> redirects to /app/s/<id>", oldSite.status === 308 && (oldSite.headers.get("location") || "").endsWith("/app/s/site_000000000000"), `status ${oldSite.status}`);
check("/app/s/<id> serves the site area", (await get("/app/s/site_000000000000")).status === 200);
const noDash = await get("/d/" + "x".repeat(43));
check("an unknown public dashboard is 404 and noindex", noDash.status === 404 && noDash.headers.get("x-robots-tag") === "noindex", `status ${noDash.status}, x-robots-tag ${noDash.headers.get("x-robots-tag")}`);
// O2: installable app, offline page, owner analytics and the public demand route.
const mf = await get("/manifest.webmanifest");
const mfBody = await mf.json().catch(() => ({}));
check("/manifest.webmanifest opens on the Inbox, standalone", mf.status === 200 && mfBody.start_url === "/app/inbox" && mfBody.display === "standalone" && (mfBody.icons || []).length === 3, `status ${mf.status}`);
const offline = await get("/offline.html");
check("/offline.html is the offline page", offline.status === 200 && (await offline.text()).includes("You're offline"), `status ${offline.status}`);
const swText = await (await get("/sw.js")).text();
check("/sw.js keeps only the shell cache", swText.includes('"w3gent-shell-v1"') && swText.includes('"/offline.html"'), "");
const noWs = await get("/api/sites/site_000000000000/analytics");
check("analytics without a workspace is refused", noWs.status === 401, `status ${noWs.status}`);
const badKey = await get("/api/public/demand?origin=" + encodeURIComponent("https://voltparts-agentic.vercel.app"), { headers: { authorization: "Bearer w3dk_" + "x".repeat(43) } });
check("/api/public/demand refuses a wrong key", badKey.status === 401, `status ${badKey.status}`);
// Differentiator 7: W3GENT for other agents.
const post = (path, body, headers = {}) => get(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const tools = await post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
const listed = await tools.json().catch(() => ({}));
check("/mcp lists the four tools, CORS *, no cookie", tools.status === 200 && listed.result?.tools?.length === 4 && tools.headers.get("access-control-allow-origin") === "*" && !tools.headers.get("set-cookie"), `status ${tools.status}`);
check("/mcp refuses GET with 405", (await get("/mcp")).status === 405);
const card = await get("/.well-known/agent-card.json");
const agent = await card.json().catch(() => ({}));
check("Agent Card names /a2a, with exactly one CORS *", card.status === 200 && agent.supportedInterfaces?.[0]?.url === origin + "/a2a" && card.headers.get("access-control-allow-origin") === "*", card.headers.get("access-control-allow-origin"));
const said = await post("/a2a", { jsonrpc: "2.0", id: 1, method: "SendMessage", params: { message: { messageId: "s1", role: "ROLE_USER", parts: [{ text: "watchable https://voltparts-agentic.vercel.app" }] } } }, { "a2a-version": "1.0" });
const reply = await said.json().catch(() => ({}));
check("/a2a answers with an agent message", reply.result?.message?.role === "ROLE_AGENT" && reply.result.message.parts.some((p) => p.data?.basis === "declared"), JSON.stringify(reply).slice(0, 120));
for (const site of ["https://voltparts-agentic.vercel.app", "https://mendwell-agentic.vercel.app"]) {
  const r = await get("/api/v1/check?site=" + encodeURIComponent(site));
  const out = await r.json().catch(() => ({}));
  check(`check API passes ${new URL(site).host}`, r.status === 200 && out.passed === true, JSON.stringify(out.checks?.filter((c) => c.status !== "passed") ?? out).slice(0, 160));
}
const image = await get("/badge.svg?site=" + encodeURIComponent("https://voltparts-agentic.vercel.app"));
check("badge is an SVG saying passed, with a date", image.status === 200 && (image.headers.get("content-type") || "").includes("image/svg+xml") && /passed \d{1,2} \w{3,4} \d{4}/.test(await image.text()));
const watch = await post("/mcp", { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "start_watch", arguments: { site: "https://voltparts-agentic.vercel.app", item: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0 } } });
const link = (await watch.json().catch(() => ({}))).result?.structuredContent;
check("start_watch gives a link and creates nothing", link?.created === false && link.url?.startsWith(origin + "/watch?"), link?.url ?? link?.reason);

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
