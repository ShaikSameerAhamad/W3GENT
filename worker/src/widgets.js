// Live widgets: one public token for up to two sites' live info, each with the site's own booking
// window and a W3GENT alert, where the site's file allows them. A widget is a bundle of shares
// (shares.js): each part's read, and its follow-up write when booking is on, so every part keeps
// the share checks (the file re-read on create and on every view, pause, revoke, counts).
import { json, err } from "./http.js";
import { recordActivity } from "./activity.js";
import { base64url } from "./crypto.js";
import { fetchDeclaration, reuseFor } from "./declaration.js";
import { loopback } from "./capabilities.js";
import { makeShare, parseArgs, parseOrigins, reusableAs } from "./shares.js";
import { OPS } from "./watch-core.js";

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const onlyKeys = (o, keys) => Object.keys(o).every((k) => keys.includes(k));
const CAP_ID = /^cap_[0-9a-f]{12}$/;
const limit = (env, name, fallback) => Number(env?.[name] || fallback);
export const selfOrigin = (env) => env?.PUBLIC_ORIGIN || "https://w3gent.vercel.app";
const words = (name) => String(name).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

// The declared entry for an action, when the provider's file is the basis.
const declaredEntry = (fetched, name) => (fetched?.status === "declared" ? fetched.declaration.capabilities[name] ?? null : null);

// The write a read leads to: the read's declared follow-up, else the site's only reusable write.
async function followupFor(db, ws, cap, fetched, siteNetworkUrl) {
  const decl = fetched?.declaration;
  if (!decl) return null;
  const named = decl.capabilities[cap.action_name]?.watch?.followup_action;
  const writes = Object.values(decl.capabilities).filter((c) => c.effect !== "read" && c.reuse === "write");
  const pick = named ? writes.find((c) => c.actionName === named) : writes.length === 1 ? writes[0] : null;
  if (!pick) return null;
  const row = await db.prepare("SELECT * FROM capabilities WHERE workspace_id=? AND site_id=? AND action_name=?").bind(ws.id, cap.site_id, pick.actionName).first();
  if (!row) return null;
  const allowed = reuseFor({ actionName: row.action_name, effect: row.effect }, fetched, siteNetworkUrl);
  if (!reusableAs(row.effect, allowed)) return null;
  return { row, entry: pick, origins: allowed.embedOrigins };
}

const alertOf = (entry) => {
  const w = entry?.watch;
  return w ? { itemKey: w.item_key, fields: w.safe_fields.map((f) => ({ name: f.name, type: f.type })), followup: w.followup_action ?? null } : null;
};

async function options(db, ws, siteId, env) {
  if (!/^site_[0-9a-f]{12}$/.test(String(siteId))) return err("not_found", 404);
  const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(siteId, ws.id).first();
  if (!site) return err("not_found", 404);
  const caps = (await db.prepare("SELECT * FROM capabilities WHERE workspace_id=? AND site_id=? AND effect='read' ORDER BY action_name").bind(ws.id, site.id).all()).results;
  const fetched = await fetchDeclaration(site.origin, { allowLoopback: loopback(env) });
  const provider = { name: fetched?.declaration?.provider?.name ?? site.network_name, origin: site.origin };
  const out = [];
  for (const cap of caps) {
    const allowed = reuseFor({ actionName: cap.action_name, effect: "read" }, fetched, site.network_url);
    if (!reusableAs("read", allowed)) continue;
    const entry = allowed.basis === "declared" ? declaredEntry(fetched, cap.action_name) : null;
    const book = allowed.basis === "declared" ? await followupFor(db, ws, cap, fetched, site.network_url) : null;
    out.push({
      capabilityId: cap.id,
      actionName: cap.action_name,
      name: entry?.name ?? words(cap.action_name),
      description: entry?.description ?? cap.description,
      inputSchema: JSON.parse(cap.input_schema),
      provider,
      book: book ? { capabilityId: book.row.id, actionName: book.row.action_name, name: book.entry.name ?? words(book.row.action_name), inputSchema: JSON.parse(book.row.input_schema), origins: book.origins } : null,
      alert: allowed.basis === "declared" ? alertOf(entry) : null,
    });
  }
  return json({ ok: true, options: out });
}

const toWidget = (r) => ({
  id: r.id,
  token: r.token,
  title: r.title,
  status: r.status,
  origins: JSON.parse(r.origins),
  parts: JSON.parse(r.parts).map((p) => ({ provider: { name: p.providerName, origin: p.origin }, readShareId: p.readShareId, writeShareId: p.writeShareId, actionName: p.actionName, args: p.args, alert: p.alert })),
  counts: { opened: Number(r.opened), bookOpened: Number(r.book_opened), confirmed: Number(r.confirmed), alertsStarted: Number(r.alerts_started) },
  createdAt: r.created_at,
  revokedAt: r.revoked_at,
});

function parsePart(p) {
  if (!isObj(p) || !onlyKeys(p, ["capabilityId", "args", "book", "alert"])) return null;
  if (typeof p.capabilityId !== "string" || !CAP_ID.test(p.capabilityId) || typeof p.book !== "boolean") return null;
  const args = parseArgs(p.args ?? {});
  if (args === null) return null;
  const alert = p.alert ?? null;
  if (alert !== null && !(isObj(alert) && onlyKeys(alert, ["field", "op", "value"]))) return null;
  return { capabilityId: p.capabilityId, argsText: args, args: JSON.parse(args), book: p.book, alert };
}

async function create(db, ws, request, now, env) {
  const b = await request.json().catch(() => null);
  if (!isObj(b) || !onlyKeys(b, ["title", "origins", "parts"]) || !Array.isArray(b.parts) || b.parts.length < 1 || b.parts.length > 2) return err("invalid_widget", 400);
  if (b.title !== undefined && !(typeof b.title === "string" && b.title.trim().length <= 80)) return err("invalid_widget", 400);
  const origins = parseOrigins(b.origins, env);
  const parts = b.parts.map(parsePart);
  if (origins === null || parts.some((p) => !p)) return err("invalid_widget", 400);
  const active = await db.prepare("SELECT COUNT(*) AS n FROM widgets WHERE workspace_id=? AND status!='revoked'").bind(ws.id).first();
  if (Number(active.n) >= limit(env, "WS_MAX_WIDGETS", 50)) return err("too_many_widgets", 409);

  // Check every part before making anything.
  const plan = [];
  for (const p of parts) {
    const cap = await db.prepare("SELECT * FROM capabilities WHERE id=? AND workspace_id=?").bind(p.capabilityId, ws.id).first();
    if (!cap) return err("capability_not_found", 404);
    if (cap.effect !== "read") return err("not_a_read", 422);
    const site = await db.prepare("SELECT * FROM sites WHERE id=? AND workspace_id=?").bind(cap.site_id, ws.id).first();
    if (!site) return err("capability_not_found", 404);
    if (plan.some((x) => x.site.origin === site.origin)) return err("same_provider", 422);
    const fetched = await fetchDeclaration(site.origin, { allowLoopback: loopback(env) });
    const allowed = reuseFor({ actionName: cap.action_name, effect: "read" }, fetched, site.network_url);
    if (!reusableAs("read", allowed)) return err("reuse_not_allowed", 409);
    let write = null;
    if (p.book) {
      const f = allowed.basis === "declared" ? await followupFor(db, ws, cap, fetched, site.network_url) : null;
      // A write is framed only on hosts the site lists; W3GENT's own page (the link) when it's listed.
      const listed = f && Array.isArray(f.origins) ? f.origins : [];
      const wanted = origins === "*" ? listed : listed.filter((o) => origins.includes(o));
      const where = [...new Set([...wanted, ...(listed.includes(selfOrigin(env)) ? [selfOrigin(env)] : [])])];
      if (!f || !where.length) return err("book_not_allowed", 422);
      write = { cap: f.row, origins: where };
    }
    if (p.alert) {
      const w = allowed.basis === "declared" ? declaredEntry(fetched, cap.action_name)?.watch : null;
      const field = w?.safe_fields.find((x) => x.name === p.alert.field);
      const item = w ? p.args[w.item_key] : undefined;
      const ok = field && Object.hasOwn(OPS, p.alert.op) && typeof p.alert.value === "number" && Number.isFinite(p.alert.value) && typeof item === "string" && item.length > 0 && item.length <= 100;
      if (!ok) return err("alert_not_allowed", 422);
    }
    const providerName = allowed.basis === "declared" ? fetched.declaration.provider.name : site.network_name;
    plan.push({ p, cap, site, fetched, write, providerName });
  }

  const made = [];
  const undo = () => Promise.all(made.map((id) => db.prepare("DELETE FROM shares WHERE id=? AND workspace_id=?").bind(id, ws.id).run()));
  const stored = [];
  for (const x of plan) {
    const read = await makeShare(db, ws, x.cap, { origins, args: x.p.argsText, fetched: x.fetched }, now, env);
    if (read.error) {
      await undo();
      return err(read.error, read.status);
    }
    made.push(read.row.id);
    let writeShareId = null;
    if (x.write) {
      const w = await makeShare(db, ws, x.write.cap, { origins: x.write.origins, args: "{}", fetched: x.fetched }, now, env);
      if (w.error) {
        await undo();
        return err(w.error === "origin_not_allowed" ? "book_not_allowed" : w.error, w.status);
      }
      made.push(w.row.id);
      writeShareId = w.row.id;
    }
    stored.push({ readShareId: read.row.id, writeShareId, origin: x.site.origin, providerName: x.providerName, actionName: x.cap.action_name, args: x.p.args, alert: x.p.alert ? { field: x.p.alert.field, op: x.p.alert.op, value: x.p.alert.value } : null });
  }
  const id = "wdg_" + hex(6);
  const title = b.title?.trim() || `Live from ${plan.map((x) => x.providerName).join(" and ")}`;
  await db
    .prepare("INSERT INTO widgets(id, token, workspace_id, title, origins, parts, status, created_at) VALUES(?,?,?,?,?,?,'active',?)")
    .bind(id, base64url(crypto.getRandomValues(new Uint8Array(32))), ws.id, title, JSON.stringify(origins), JSON.stringify(stored), now)
    .run();
  await recordActivity(db, ws.id, "widget.published", { title, sites: plan.map((x) => x.site.origin) }, now);
  return json({ ok: true, widget: toWidget(await db.prepare("SELECT * FROM widgets WHERE id=?").bind(id).first()) });
}

async function act(db, ws, id, verb, now) {
  const row = await db.prepare("SELECT * FROM widgets WHERE id=? AND workspace_id=?").bind(id, ws.id).first();
  if (!row) return err("widget_not_found", 404);
  if (row.status === "revoked") return err("widget_revoked", 409);
  if (verb === "pause" && row.status === "active") await db.prepare("UPDATE widgets SET status='paused' WHERE id=?").bind(id).run();
  else if (verb === "resume" && row.status === "paused") await db.prepare("UPDATE widgets SET status='active' WHERE id=?").bind(id).run();
  else if (verb === "revoke") {
    await db.prepare("UPDATE widgets SET status='revoked', revoked_at=? WHERE id=?").bind(now, id).run();
    const ids = JSON.parse(row.parts).flatMap((p) => [p.readShareId, p.writeShareId]).filter(Boolean);
    for (const s of ids) await db.prepare("UPDATE shares SET status='revoked', revoked_at=? WHERE id=? AND workspace_id=? AND status!='revoked'").bind(now, s, ws.id).run();
  } else return json({ ok: true, widget: toWidget(row) });
  await recordActivity(db, ws.id, `widget.${{ pause: "paused", resume: "resumed", revoke: "revoked" }[verb]}`, { title: row.title }, now);
  return json({ ok: true, widget: toWidget(await db.prepare("SELECT * FROM widgets WHERE id=?").bind(id).first()) });
}

export const forgetWidgets = (db, ws) => db.prepare("DELETE FROM widgets WHERE workspace_id=?").bind(ws.id);

export async function widgetsRoute(db, ws, request, path, now, env = {}) {
  const m = request.method;
  if (path === "/widgets/options" && m === "GET") return options(db, ws, new URL(request.url).searchParams.get("siteId"), env);
  if (path === "/widgets" && m === "GET") {
    const rows = await db.prepare("SELECT * FROM widgets WHERE workspace_id=? ORDER BY created_at DESC LIMIT 100").bind(ws.id).all();
    return json({ ok: true, widgets: rows.results.map(toWidget) });
  }
  if (path === "/widgets" && m === "POST") return create(db, ws, request, now, env);
  const a = path.match(/^\/widgets\/(wdg_[0-9a-f]{12})\/(pause|resume|revoke)$/);
  if (a && m === "POST") return act(db, ws, a[1], a[2], now);
  return null;
}
