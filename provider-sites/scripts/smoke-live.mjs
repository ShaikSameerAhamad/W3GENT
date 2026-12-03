// Live smoke check of both sites over HTTPS. Prints one PASS/FAIL line per check and
// exits 1 on any FAIL. Makes no writes and never sends a key.
// Usage: node scripts/smoke-live.mjs [voltparts origin] [mendwell origin]
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const VOLT = (process.argv[2] || "https://voltparts-agentic.vercel.app").replace(/\/$/, "");
const MEND = (process.argv[3] || "https://mendwell-agentic.vercel.app").replace(/\/$/, "");
const SITES = [
  // partner = the production partner origin the CSP allows, also when checking preview URLs.
  { name: "VoltParts", origin: VOLT, network: "parts_supply", write: "ReservePart.definition", partner: "https://mendwell-agentic.vercel.app" },
  { name: "Mendwell", origin: MEND, network: "repair_service", write: "BookAppointment.definition", partner: "https://voltparts-agentic.vercel.app" },
];
const FREE_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
const SECRET = /nvapi-[A-Za-z0-9_-]{8,}|otk_[A-Za-z0-9_]{8,}|BACKEND_(SECRET|KEY|AUTH)\s*[:=]\s*["']?[A-Za-z0-9]{8,}/;
const seen = [];
let failed = 0;

async function get(url, init = {}) {
  const response = await fetch(url, { redirect: "manual", ...init, headers: { "user-agent": "provider-smoke-check", ...(init.headers || {}) } });
  const text = await response.text();
  seen.push({ url, text });
  return { status: response.status, headers: response.headers, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
}

async function check(name, fn) {
  try {
    const detail = await fn();
    console.log(`PASS ${name}${detail ? ` (${detail})` : ""}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}: ${error.message}`);
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function cspOf(headers) {
  return Object.fromEntries(String(headers.get("content-security-policy") || "").split(";").map((d) => d.trim()).filter(Boolean).map((d) => { const [k, ...v] = d.split(/\s+/); return [k, v]; }));
}

for (const s of SITES) {
  for (const file of ["agent-manifest.json", `${s.network}.network.json`, "links.json", "bridge/agent-manifest.json"]) {
    await check(`${s.name} ${file} is public with CORS *`, async () => {
      const r = await get(`${s.origin}/${file}`, { headers: { origin: "https://example.com" } });
      expect(r.status === 200, `HTTP ${r.status}`);
      expect(r.json, "not JSON");
      if (!file.startsWith("bridge/")) expect(r.headers.get("access-control-allow-origin") === "*", "no CORS *");
    });
  }
  await check(`${s.name} /.well-known/w3gent.json 200 CORS * version w3gent.capabilities/v1`, async () => {
    const r = await get(`${s.origin}/.well-known/w3gent.json`, { headers: { origin: "https://example.com" } });
    expect(r.status === 200, `HTTP ${r.status}`);
    expect(r.headers.get("access-control-allow-origin") === "*", "no CORS *");
    expect(r.json?.version === "w3gent.capabilities/v1", "wrong version");
    const manifest = (await get(`${s.origin}/agent-manifest.json`)).json;
    expect(JSON.stringify(manifest?.w3gent) === JSON.stringify(r.json), "the manifest's w3gent block differs");
    expect((manifest?.allowed_peers || []).includes("https://w3gent.vercel.app"), "W3GENT is not an allowed peer");
  });
  await check(`${s.name} shares its booking as a window write`, async () => {
    const r = await get(`${s.origin}/bridge/bridge-actions.js`);
    expect(r.status === 200 && r.text.includes(s.write), "bridge-actions.js does not register the write");
  });
  await check(`${s.name} receipts/check answers ok false for a made-up reference`, async () => {
    const r = await get(`${s.origin}/api/receipts/check?reference=NOPE-0000&check=${"0".repeat(32)}`);
    expect(r.status === 200 && r.json?.ok === false && r.json?.reason === "Receipt not found.", `HTTP ${r.status}`);
  });
  await check(`${s.name} /api/admin/inventory without a cookie is refused`, async () => {
    const r = await get(`${s.origin}/api/admin/${s.name === "VoltParts" ? "inventory" : "schedule"}`);
    expect(r.status === 401, `HTTP ${r.status}`);
  });
  await check(`${s.name} free AI refuses a foreign Origin`, async () => {
    const r = await get(`${s.origin}/api/llm/v1/chat/completions`, { method: "POST", headers: { origin: "https://example.com", "content-type": "application/json" }, body: JSON.stringify({ model: FREE_MODEL, messages: [{ role: "user", content: "hi" }] }) });
    expect(r.status === 403, `HTTP ${r.status}`);
  });
  await check(`${s.name} free AI lists exactly the free model`, async () => {
    const r = await get(`${s.origin}/api/llm/v1/models`);
    expect(r.status === 200, `HTTP ${r.status}`);
    expect(JSON.stringify(r.json?.data?.map((m) => m.id)) === JSON.stringify([FREE_MODEL]), r.text.slice(0, 120));
  });
  for (const [path, ancestors] of [["/", "'self'"], ["/bridge/action-bridge.html", undefined], ["/admin", "'none'"]]) {
    await check(`${s.name} CSP on ${path} (frame-ancestors ${ancestors ?? "absent"})`, async () => {
      const r = await get(`${s.origin}${path}`);
      expect(r.status === 200, `HTTP ${r.status}`);
      // Two matching header rules arrive joined by ", " and browsers enforce both: exactly one policy.
      expect(!String(r.headers.get("content-security-policy") || "").includes(","), "more than one CSP was sent");
      const p = cspOf(r.headers);
      expect(p["script-src"]?.join(" ") === "'self'", "script-src is not 'self'");
      expect(p["frame-ancestors"]?.join(" ") === ancestors, `frame-ancestors is ${p["frame-ancestors"]?.join(" ") ?? "absent"}`);
      expect(p["connect-src"]?.includes(s.partner), "connect-src lacks the partner");
    });
  }
}

await check("VoltParts public availability feed has the watch shape", async () => {
  const r = await get(`${VOLT}/api/public/availability.json`, { headers: { origin: "https://example.com" } });
  expect(r.status === 200, `HTTP ${r.status}`);
  expect(JSON.stringify(Object.keys(r.json || {})) === JSON.stringify(["ok", "currency", "demo", "revision", "updatedAt", "items"]), "keys changed");
  expect(r.headers.get("access-control-allow-origin") === "*", "no CORS *");
  return `${r.json.items.length} items, revision ${r.json.revision}`;
});

// Plan 7: Mendwell calls W3GENT, whose bridge shares its watch actions.
await check("Mendwell's network names W3GENT as a partner", async () => {
  const r = await get(`${MEND}/repair_service.network.json`);
  const front = (r.json?.tools || []).find((t) => t.name === "repair_assistant");
  expect(front?.tools?.includes("https://w3gent.vercel.app/w3gent"), "no W3GENT partner tool");
});
await check("W3GENT's bridge manifest names bridge-actions.js", async () => {
  const r = await get("https://w3gent.vercel.app/bridge/agent-manifest.json");
  expect(r.json?.actions?.module === "./bridge-actions.js", `module ${r.json?.actions?.module}`);
});

const checker = join(ROOT, ".build", "voltparts", ".official", "skills", "agentify-website", "scripts", "check_partner.mjs");
for (const [s, other] of [[SITES[0], SITES[1]], [SITES[1], SITES[0]]]) {
  await check(`check_partner: ${s.name} can be called from ${other.name}`, async () => {
    expect(existsSync(checker), "run node scripts/build-local.mjs voltparts first");
    const out = execFileSync(process.execPath, [checker, `${s.origin}/${s.network}`, "--origin", other.origin], { encoding: "utf8" });
    expect(/^OK: /m.test(out), out.split("\n").slice(-3).join(" "));
  });
}

await check("no response body contains a key or backend secret", async () => {
  const leaks = seen.filter((r) => SECRET.test(r.text)).map((r) => r.url);
  expect(leaks.length === 0, leaks.join(", "));
  return `${seen.length} responses scanned`;
});

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
