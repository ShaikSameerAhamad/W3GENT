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

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
