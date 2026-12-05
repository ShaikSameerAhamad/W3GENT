// The receipts wallet (design 7.15): every provider receipt this workspace got through W3GENT, from
// share links, embeds opened full-page and watch alerts. W3GENT never holds the booking; it can ask
// the provider's own check link whether the receipt stands, and stores only the answer's status word.
import { json, err } from "./http.js";
import { hit, utcDay } from "./limits.js";
import { recordActivity, chainHead } from "./activity.js";
import { safeFetchText } from "./safe-fetch.js";
import { loopback } from "./capabilities.js";
import { bump } from "./stats.js";

const MAX_LIST = 200;
const CHECK_ALL = 20;
const hostOf = (origin) => {
  try {
    return origin ? new URL(origin).host : null;
  } catch {
    return null;
  }
};
const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

// One SELECT shape for every receipt read: the attempt with its share's or its watch's provider.
const SELECT =
  "SELECT a.*, COALESCE(s.provider_name, w.provider_name) AS provider_name, w.requested_by AS requested_by, w.field AS watch_field FROM action_attempts a " +
  "LEFT JOIN shares s ON s.id=a.share_id LEFT JOIN watch_events e ON e.id=a.watch_event_id LEFT JOIN watches w ON w.id=e.watch_id ";

export const toReceipt = (r) => ({
  id: r.id,
  provider: r.provider_name ?? hostOf(r.origin),
  origin: r.origin,
  actionName: r.action_name,
  via: r.watch_event_id ? "watch" : r.share_id ? "share" : "chat",
  startedFrom: hostOf(r.requested_by),
  field: r.watch_field ?? null,
  status: r.status,
  reference: r.provider_reference,
  summary: r.summary,
  verifyUrl: r.verify_url,
  check: r.check_result ? { result: r.check_result, providerStatus: r.provider_status, checkedAt: r.checked_at } : null,
  createdAt: r.created_at,
  evidence: r.evidence ? parse(r.evidence) : null,
});

export async function listReceipts(db, ws, limit = MAX_LIST) {
  const rows = (await db.prepare(SELECT + "WHERE a.workspace_id=? AND a.status IN ('confirmed','unknown') ORDER BY a.created_at DESC, a.rowid DESC LIMIT ?").bind(ws.id, limit).all()).results;
  return rows.map(toReceipt);
}

// Asks the provider's check link; valid only for { ok: true, reference: <same>, status: <≤ 40> }.
export async function checkReceipt(db, ws, row, now, env = {}) {
  const got = await safeFetchText(row.verify_url, { allowLoopback: loopback(env), timeoutMs: Number(env.RECEIPT_CHECK_TIMEOUT_MS || 8000), maxBytes: 4096, accept: "application/json" });
  const body = got.ok ? parse(got.text) : null;
  let result = "unreachable";
  let status = null;
  if (body && body.ok === false) result = "not_found";
  else if (body && body.ok === true && typeof body.status === "string" && body.status.length <= 40 && typeof body.reference === "string") {
    result = body.reference === row.provider_reference ? "valid" : "mismatch";
    if (result === "valid") status = body.status;
  }
  await db.prepare("UPDATE action_attempts SET check_result=?, provider_status=?, checked_at=? WHERE id=?").bind(result, status, now, row.id).run();
  await recordActivity(db, ws.id, "receipt.checked", { origin: row.origin, reference: row.provider_reference, result }, now);
  await bump(db, now, "receipts_checked");
  return toReceipt(await db.prepare(SELECT + "WHERE a.id=?").bind(row.id).first());
}

const allowed = async (db, ws, now, env) => {
  const day = utcDay(Date.parse(now));
  return (await hit(db, `wrcheck:${day}`, ws.id, Number(env.WS_RECEIPT_CHECKS_DAY || 100), day)).ok;
};

export async function receiptsRoute(db, ws, request, path, now, env = {}) {
  const m = request.method;
  if (path === "/receipts" && m === "GET") return json({ ok: true, receipts: await listReceipts(db, ws) });
  if (path === "/receipts/export" && m === "GET") {
    const res = json({ format: "w3gent-receipts-v1", exportedAt: now, activityChainHead: await chainHead(db, ws.id), receipts: await listReceipts(db, ws) });
    res.headers.set("content-disposition", 'attachment; filename="w3gent-receipts.json"');
    return res;
  }
  const one = path.match(/^\/receipts\/(att_[0-9a-f]{12})\/check$/);
  if (one && m === "POST") {
    const row = await db.prepare(SELECT + "WHERE a.id=? AND a.workspace_id=? AND a.status IN ('confirmed','unknown')").bind(one[1], ws.id).first();
    if (!row) return err("not_found", 404);
    if (!row.verify_url) return err("no_check_link", 409);
    if (!(await allowed(db, ws, now, env))) return err("rate_limited", 429);
    return json({ ok: true, receipt: await checkReceipt(db, ws, row, now, env) });
  }
  if (path === "/receipts/check" && m === "POST") {
    // Never-checked first, then the oldest check: at most 20 per request (a free Worker has 50 subrequests).
    const rows = (await db.prepare(SELECT + "WHERE a.workspace_id=? AND a.status IN ('confirmed','unknown') AND a.verify_url IS NOT NULL ORDER BY a.checked_at IS NOT NULL, a.checked_at, a.created_at LIMIT ?").bind(ws.id, CHECK_ALL).all()).results;
    let checked = 0;
    for (const row of rows) {
      if (!(await allowed(db, ws, now, env))) break;
      await checkReceipt(db, ws, row, now, env);
      checked++;
    }
    return json({ ok: true, checked, receipts: await listReceipts(db, ws) });
  }
  return null;
}
