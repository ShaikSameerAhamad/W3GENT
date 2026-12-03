// Differentiator 4: watches across two sites. A pair is two ordinary watches that never alert on
// their own. When both are true together each gets one event: the first is the alert (pushed and in
// the Inbox), the second is linked to it and silent, so each step keeps its own outcome and receipt.
import { isStale, describe } from "./watch-core.js";
import { recordActivity } from "./activity.js";

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const newPairId = () => "pair_" + hex(6);
const sides = async (db, pairId) => (await db.prepare("SELECT * FROM watches WHERE pair_id=? ORDER BY rowid").bind(pairId).all()).results;

// After a run: for each pair it touched, raise the alert when both sides are now true.
export async function checkPairs(db, pairIds, now) {
  let alerts = 0;
  for (const pairId of pairIds) {
    const [a, b] = await sides(db, pairId);
    if (!a || !b) continue;
    // Paused, withdrawn, failing or out of date can't raise the alert. Only a good read that is
    // false arms it again: a failed read or a pause is not "it stopped being true".
    const good = (w) => w.status === "active" && !Number(w.failures);
    const true_ = (w) => good(w) && w.last_match && !isStale(w.last_ok_at, w.cadence, Date.parse(now));
    if ([a, b].some((w) => good(w) && !w.last_match)) {
      if (a.pair_met || b.pair_met) await db.prepare("UPDATE watches SET pair_met=0 WHERE pair_id=?").bind(pairId).run();
      continue;
    }
    if (!(true_(a) && true_(b)) || (a.pair_met && b.pair_met)) continue;
    // One transaction: both events are written only while the pair isn't marked alerted, then it is
    // marked. A failure leaves neither, and an overlapping run finds it marked.
    const ids = ["wev_" + hex(6), "wev_" + hex(6)];
    const inserts = [a, b].map((w, i) =>
      db
        .prepare("INSERT INTO watch_events(id, watch_id, workspace_id, observed, revision, source_time, dedupe_key, created_at, callback_done_at, pair_event, pair_secondary, pushed_at, seen_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM watches WHERE pair_id=? AND pair_met=0)")
        .bind(ids[i], w.id, w.workspace_id, w.last_value, w.last_revision, w.last_source_time, "pair:" + now, now, now, ids[1 - i], i, i ? now : null, i ? now : null, pairId),
    );
    const results = await db.batch([...inserts, db.prepare("UPDATE watches SET pair_met=1 WHERE pair_id=?").bind(pairId)]);
    if (results[0].meta.changes !== 1) continue;
    await recordActivity(db, a.workspace_id, "watch.matched", { watch: a.id, field: a.field, value: a.last_value, with: b.id }, now);
    alerts++;
  }
  return alerts;
}

const words = (w) => describe({ providerName: w.provider_name, itemValue: w.item_value, field: w.field, op: w.op, value: w.value }).title;

// The one push for a pair alert, from the first side's queued event.
export async function pairPayload(db, w, ev) {
  const other = await db.prepare("SELECT * FROM watches WHERE pair_id=? AND id!=?").bind(w.pair_id, w.id).first();
  return {
    title: "Both are true now",
    body: `${words(w)} · ${other ? words(other) : "the other watch"}. Nothing is reserved; open to recheck and decide.`,
    url: `/app/watches/${w.id}/event/${ev.id}`,
    tag: "watch-" + w.pair_id,
  };
}

// The other side of a pair alert, for its page.
export async function pairPartner(db, ws, w, eventRow) {
  if (!w.pair_id || !eventRow.pair_event) return null;
  const event = await db.prepare("SELECT * FROM watch_events WHERE id=? AND workspace_id=?").bind(eventRow.pair_event, ws.id).first();
  const watch = event && (await db.prepare("SELECT * FROM watches WHERE id=? AND workspace_id=?").bind(event.watch_id, ws.id).first());
  return watch ? { watch, event } : null;
}
