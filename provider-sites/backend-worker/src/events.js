// Differentiator 3: Mendwell's receiving end of W3GENT's callbacks. An event is believed only when
// W3GENT's Ed25519 key (pinned in wrangler.toml, published at w3gent.vercel.app/events.pub.pem)
// signed it; it is kept a week, under W3GENT's random reference, and holds nothing personal.
import { json, err } from "./http.js";

const REF = /^cbr_[A-Za-z0-9_-]{43}$/;
const ID = /^wev_[0-9a-f]{12}$/;
const DAY = 86400000;
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
// RFC 8785 for this flat body of strings, numbers and null: sorted keys, JSON.stringify values.
const canonical = (o) => JSON.stringify(Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])));
const text = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max;

async function signed(body, signature, key) {
  try {
    const pub = await crypto.subtle.importKey("raw", bytes(key), { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, pub, bytes(signature), new TextEncoder().encode(canonical(body)));
  } catch {
    return false;
  }
}

async function receive(request, env) {
  if (!env.W3GENT_EVENTS_KEY) return err("Events are not set up.", 503);
  const raw = await request.text();
  let b;
  try {
    b = raw.length <= 4096 ? JSON.parse(raw) : null;
  } catch {
    b = null;
  }
  if (!b || typeof b !== "object" || Array.isArray(b)) return err("Invalid event.", 400);
  if (!(await signed(b, request.headers.get("w3gent-signature") || "", env.W3GENT_EVENTS_KEY))) return err("Bad signature.", 401);
  const now = Date.now();
  const sent = Date.parse(b.sentAt);
  if (b.type !== "w3gent.watch.matched" || !ID.test(b.id) || !REF.test(b.ref) || !text(b.provider, 200) || !text(b.item, 100) || !text(b.field, 64) || !Number.isFinite(b.observed) || !(sent > now - DAY && sent < now + 300000)) return err("Invalid event.", 400);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM w3gent_events WHERE received_at < ?").bind(new Date(now - 7 * DAY).toISOString()),
    env.DB.prepare("INSERT OR IGNORE INTO w3gent_events(id, ref, provider, item, field, observed, followup, sent_at, received_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(b.id, b.ref, b.provider, b.item, b.field, b.observed, text(b.followupAction, 64) ? b.followupAction : null, b.sentAt, new Date(now).toISOString()),
  ]);
  return new Response(null, { status: 204 });
}

async function list(request, env) {
  const ref = new URL(request.url).searchParams.get("ref") || "";
  if (!REF.test(ref)) return json({ ok: true, events: [] });
  const rows = (await env.DB.prepare("SELECT id, provider, item, field, observed, followup, sent_at FROM w3gent_events WHERE ref=? ORDER BY sent_at DESC LIMIT 5").bind(ref).all()).results;
  return json({ ok: true, events: rows.map((r) => ({ id: r.id, provider: r.provider, item: r.item, field: r.field, observed: r.observed, followupAction: r.followup, sentAt: r.sent_at })) });
}

export const handleEvents = (request, env) => (request.method === "POST" ? receive(request, env) : list(request, env));
