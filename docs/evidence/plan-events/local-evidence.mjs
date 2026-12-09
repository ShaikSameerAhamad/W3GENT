// Local evidence for W3GENT Events (needs nothing else on ports 8788/8790-8808/8899).
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { writeFileSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { TEST_BACKEND_KEY } from "../../../web/e2e/start-worker-key.mjs";
const W = "http://127.0.0.1:8788", SHOP = "http://127.0.0.1:8802";
const sh = process.platform === "win32";
const kids = [spawn("node", ["web/e2e/fixture-sites.mjs"], { stdio: "ignore", shell: sh }), spawn("node", ["web/e2e/start-worker.mjs"], { stdio: "ignore", shell: sh })];
const done = (code) => { for (const k of kids) spawnSync(sh ? "taskkill" : "kill", sh ? ["/pid", String(k.pid), "/T", "/F"] : [String(k.pid)]); srv.close(); rmSync("worker/.evidence.sql", { force: true }); process.exit(code); };
const wait = async (u) => { for (let i = 0; i < 180; i++) { try { if ((await fetch(u)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 1000)); } throw new Error("not up: " + u); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SECRET = "whsec_" + Buffer.from("evidence-secret-0123456789abcdef").toString("base64");
const got = [];
const srv = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const h = req.headers;
    const want = "v1," + createHmac("sha256", Buffer.from(SECRET.slice(6), "base64")).update(`${h["webhook-id"]}.${h["webhook-timestamp"]}.${body}`).digest("base64");
    const j = JSON.parse(body);
    got.push({ type: j.type ?? "event", signatureOk: h["webhook-signature"] === want, kind: j.data?.kind, item: j.data?.item, fields: j.data?.fields });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(j.type === "verification" ? JSON.stringify({ challenge: j.challenge }) : "{}");
  });
}).listen(8899, "127.0.0.1");
const out = (k, v) => console.log(k.padEnd(28), typeof v === "string" ? v : JSON.stringify(v));
let id = 0;
const mcp = async (method, params, auth) => {
  const r = await fetch(W + "/public/agent/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json", "x-demo-auth": TEST_BACKEND_KEY, "mcp-protocol-version": "2026-07-28", "mcp-method": method, ...(params?.name ? { "mcp-name": params.name } : {}), ...(auth ? { authorization: "Bearer " + auth } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params: { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} } } }) });
  return { status: r.status, www: r.headers.get("www-authenticate"), body: await r.json().catch(() => null) };
};
const cron = (c) => fetch(`${W}/__scheduled?cron=${encodeURIComponent(c)}`);
const d1 = (sql) => {
  writeFileSync("worker/.evidence.sql", sql);
  const o = spawnSync(sh ? "npx.cmd" : "npx", ["wrangler", "d1", "execute", "DB", "--local", "--json", "--file", ".evidence.sql"], { cwd: "worker", encoding: "utf8", shell: sh }).stdout;
  return JSON.parse(o.slice(o.indexOf("[")))[0].results;
};
try {
  await wait(SHOP + "/agent-manifest.json");
  await wait(W + "/health");
  await fetch(SHOP + "/__stock?n=0&rev=1");
  const now = new Date().toISOString();
  d1(`INSERT INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at) VALUES('lst_evidence','${SHOP}','fixture_shop','${SHOP}/fixture_shop','${SHOP}','Fixture shop','Evidence','ws','listed','${now}','${now}','[]',0,'${now}')`);
  await cron("47 * * * *"); // hourly: sync feeds from listings
  await sleep(4000);
  const list = await mcp("events/list", {});
  if (!list.body?.result) console.log("LIST", list.status, JSON.stringify(list.body), JSON.stringify(d1("SELECT id, origin, action_name, ended_reason FROM event_feeds")));
  const name = list.body.result.events[0].name;
  out("events/list", list.body.result.events.map((e) => e.name));
  const first = await mcp("events/poll", { name, arguments: {}, cursor: null });
  out("poll (no sign-in)", { status: first.status, events: first.body.result.events.length, nextPollMs: first.body.result.nextPollMs });
  const anon = await mcp("events/subscribe", { name, arguments: {}, delivery: { mode: "webhook", url: "http://127.0.0.1:8899/hook", secret: SECRET } });
  out("subscribe without sign-in", { status: anon.status, code: anon.body?.error?.code, www: anon.www });
  const wsSecret = "E".repeat(43);
  const wsH = { "x-demo-auth": TEST_BACKEND_KEY, "x-workspace-secret": wsSecret, "content-type": "application/json" };
  await fetch(W + "/workspace/ensure", { method: "POST", headers: wsH, body: "{}" });
  const key = await (await fetch(W + "/events/keys", { method: "POST", headers: wsH, body: JSON.stringify({ name: "evidence" }) })).json();
  const sub = await mcp("events/subscribe", { name, arguments: { kinds: ["item.changed"] }, delivery: { mode: "webhook", url: "http://127.0.0.1:8899/hook", secret: SECRET } }, key.key);
  out("subscribe with API key", { id: sub.body.result?.id, error: sub.body.error });
  await cron("* * * * *"); // baseline
  await sleep(4000);
  await fetch(SHOP + "/__stock?n=5&rev=2");
  await sleep(62_000); // the shop declares min_poll_interval_seconds 60
  await cron("* * * * *"); // diff + deliver
  await sleep(1500);
  const next = await mcp("events/poll", { name, arguments: {}, cursor: first.body.result.cursor });
  out("poll with cursor", next.body.result.events.map((e) => ({ kind: e.data.kind, item: e.data.item, fields: e.data.fields, previous: e.data.previous })));
  out("webhook receiver got", got);
  out("D1 rows", d1("SELECT (SELECT COUNT(*) FROM event_feeds) feeds,(SELECT COUNT(*) FROM event_items) items,(SELECT COUNT(*) FROM feed_events) events,(SELECT COUNT(*) FROM webhook_deliveries) deliveries,(SELECT COUNT(*) FROM event_subscriptions) subs")[0]);
  const ok = next.body.result.events.length >= 1 && got.some((g) => g.type === "verification" && g.signatureOk) && got.some((g) => g.type === "event" && g.signatureOk && g.kind === "item.changed");
  out("RESULT", ok ? "PASS" : "FAIL");
  done(ok ? 0 : 1);
} catch (e) {
  console.error(e);
  done(1);
}
