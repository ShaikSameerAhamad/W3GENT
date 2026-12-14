// A small receiver for W3GENT Events webhooks, the way an agent builder's backend would do it.
// POST /subscribe  signs this receiver up with W3GENT (its own API key, address and secret).
// POST /hook       checks W3GENT's Standard Webhooks signature, answers the challenge, keeps changes.
// GET  /           shows the last changes it received.
// Secrets: WEBHOOK_SECRET (whsec_...), W3GENT_API_KEY (w3k_...). KV: HOOKS. Vars: EVENT_NAME, W3GENT_MCP,
// HOOK_URL (the public address W3GENT posts to, when a pass-through sits in front; see vercel/).
const TOLERANCE_S = 300;
const KEEP_S = 7 * 86400;
const enc = new TextEncoder();

function secretBytes(secret) {
  const m = String(secret || "").match(/^whsec_([A-Za-z0-9+/]+={0,2})$/);
  return m ? Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)) : null;
}

// Standard Webhooks: v1,base64(HMAC-SHA256(secret, "id.timestamp.body")), compared in constant time.
async function verified(env, request, body) {
  const id = request.headers.get("webhook-id");
  const ts = request.headers.get("webhook-timestamp");
  const given = request.headers.get("webhook-signature") || "";
  const key = secretBytes(env.WEBHOOK_SECRET);
  if (!id || !/^\d{1,12}$/.test(ts || "") || !key) return null;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > TOLERANCE_S) return null;
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const want = "v1," + btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(`${id}.${ts}.${body}`)))));
  const ok = given.split(" ").some((sig) => sig.length === want.length && [...sig].reduce((d, c, i) => d | (c.charCodeAt(0) ^ want.charCodeAt(i)), 0) === 0);
  return ok ? id : null;
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

async function hook(request, env) {
  const body = await request.text();
  if (body.length > 65536) return new Response(null, { status: 413 });
  const id = await verified(env, request, body);
  if (!id) return new Response(null, { status: 401 });
  let msg;
  try {
    msg = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (msg.type === "verification") return json({ challenge: msg.challenge });
  // Keyed by time then webhook-id: a retried delivery overwrites itself, the page lists newest first.
  const key = `ev:${String(msg.timestamp || "").slice(0, 30)}:${id.slice(0, 80)}`;
  await env.HOOKS.put(key, JSON.stringify({ ...msg, receivedAt: new Date().toISOString() }), { expirationTtl: KEEP_S });
  return new Response(null, { status: 204 });
}

async function subscribe(request, env) {
  const url = new URL(request.url);
  const r = await fetch(env.W3GENT_MCP || "https://w3gent.vercel.app/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", "mcp-protocol-version": "2025-11-25", authorization: "Bearer " + env.W3GENT_API_KEY },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "subscribe_webhook", arguments: { name: env.EVENT_NAME, url: env.HOOK_URL || url.origin + "/hook", secret: env.WEBHOOK_SECRET } } }),
  });
  const out = await r.json().catch(() => null);
  return json(out?.result?.structuredContent ?? { ok: false, reason: "w3gent_unreachable", status: r.status }, r.ok ? 200 : 502);
}

async function page(env) {
  const keys = (await env.HOOKS.list({ prefix: "ev:" })).keys.map((k) => k.name).sort().reverse().slice(0, 20);
  const rows = [];
  for (const k of keys) {
    const e = JSON.parse((await env.HOOKS.get(k)) || "{}");
    const d = e.data || {};
    const changed = Object.keys(d.previous || {}).map((f) => `${esc(f)}: ${esc(d.previous[f])} → ${esc(d.fields?.[f])}`).join(", ");
    rows.push(`<tr><td>${esc(e.timestamp)}</td><td>${esc(d.kind)}</td><td>${esc(d.item)}</td><td>${changed || "—"}</td><td>${esc(e.receivedAt)}</td></tr>`);
  }
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>W3GENT webhook receiver</title>
<style>body{font:15px system-ui;margin:2rem;background:#0f0f10;color:#eee}td,th{padding:.4rem .8rem;border-bottom:1px solid #333;text-align:left}small{color:#999}</style>
<h1>Changes received from W3GENT</h1><p><small>Each one arrived as a signed webhook; signature checked before it was kept. Newest first.</small></p>
<table><tr><th>Changed at</th><th>Kind</th><th>Item</th><th>Change</th><th>Received</th></tr>${rows.join("") || '<tr><td colspan="5">Nothing yet.</td></tr>'}</table>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/hook") return request.method === "POST" ? hook(request, env) : new Response(null, { status: 405 });
    if (pathname === "/subscribe") return request.method === "POST" ? subscribe(request, env) : new Response(null, { status: 405 });
    if (pathname === "/" && request.method === "GET") return page(env);
    return new Response(null, { status: 404 });
  },
};
