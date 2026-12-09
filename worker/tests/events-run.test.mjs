// W3GENT Events: event feeds come from public listings' declarations; the every-minute run reads
// only feeds someone is listening to, no faster than declared, and logs changes once.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { env } from "./helpers.mjs";
import { serve, restoreFetch, VOLT_DECL, BASE, feed } from "./reuse-helpers.mjs";
import { syncFeedsForOrigin, syncEventFeeds, listen, runEventFeeds, endFeedsForOrigin, pruneEvents } from "../src/events-run.js";

afterEach(restoreFetch);
const clone = (v) => JSON.parse(JSON.stringify(v));
const T0 = Date.parse("2026-12-09T10:00:00.000Z");
const at = (m) => new Date(T0 + m * 60000).toISOString();

function listing(e, { status = "listed", hidden = null } = {}) {
  e.DB.raw
    .prepare("INSERT INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at, ops_hidden_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)")
    .run("lst_volt", BASE, "parts_supply", BASE + "/parts_supply", BASE, "VoltParts", "", "ws_owner", status, at(-60), at(-60), "[]", at(-60), hidden);
}

async function setup({ envOver = {}, decl = VOLT_DECL } = {}) {
  const s = { decl: clone(decl), feed: feed(0, 4) };
  serve(s);
  const e = env({ EVENTS_CURSOR_KEY: "cursor-key-0123456789", ...envOver });
  listing(e);
  await syncFeedsForOrigin(e.DB, e, BASE, at(-1));
  const f = await e.DB.prepare("SELECT * FROM event_feeds WHERE action_name='get_part_availability'").first();
  return { e, s, f };
}
const logged = async (e) => (await e.DB.prepare("SELECT * FROM feed_events ORDER BY seq").all()).results;
const feedRow = (e, id) => e.DB.prepare("SELECT * FROM event_feeds WHERE id=?").bind(id).first();

test("a listed site's watchable actions become event feeds; others don't", async () => {
  const { e, f } = await setup();
  assert.ok(f);
  assert.equal(f.origin, BASE);
  assert.equal(f.min_poll, 60);
  assert.deepEqual(JSON.parse(f.safe_fields_json).map((x) => x.name), ["stock", "price", "revision"]);
  const all = (await e.DB.prepare("SELECT action_name FROM event_feeds").all()).results;
  assert.deepEqual(all.map((r) => r.action_name), ["get_part_availability"]);
});

test("a site that isn't listed, or is hidden by ops, gets no feeds", async () => {
  serve({ decl: clone(VOLT_DECL) });
  const e = env({ EVENTS_CURSOR_KEY: "k-0123456789abcdef" });
  assert.equal(await syncFeedsForOrigin(e.DB, e, BASE, at(0)), 0);
  listing(e, { hidden: at(-1) });
  assert.equal(await syncFeedsForOrigin(e.DB, e, BASE, at(0)), 0);
  assert.equal((await e.DB.prepare("SELECT COUNT(*) AS n FROM event_feeds").first()).n, 0);
});

test("the first fetch is a baseline; a later change logs one item.changed with seq 1", async () => {
  const { e, s, f } = await setup();
  await listen(e.DB, f.id, at(0));
  assert.equal(await runEventFeeds(e.DB, e, at(0)), 1);
  assert.equal((await logged(e)).length, 0);
  s.feed = feed(3, 5);
  assert.equal(await runEventFeeds(e.DB, e, at(1)), 1);
  const [ev] = await logged(e);
  assert.equal(ev.seq, 1);
  assert.equal(ev.kind, "item.changed");
  assert.equal(ev.item_key, "BAT-PXL7A-01");
  assert.match(ev.event_id, /^fev_[0-9a-f]{16}$/);
  const data = JSON.parse(ev.data_json);
  assert.deepEqual(data.fields, { stock: 3, price: 1250, revision: 5 });
  assert.deepEqual(data.previous, { stock: 0, revision: 4 });
  assert.equal(data.site, BASE);
  assert.equal(data.action, "get_part_availability");
  assert.equal((await feedRow(e, f.id)).next_seq, 2);
});

test("a feed nobody listens to isn't fetched", async () => {
  const { e, s } = await setup();
  s.feedRequests = 0;
  assert.equal(await runEventFeeds(e.DB, e, at(0)), 0);
  assert.equal(s.feedRequests, 0);
});

test("listen writes at most once a minute", async () => {
  const { e, f } = await setup();
  assert.equal(await listen(e.DB, f.id, at(0)), true);
  assert.equal(await listen(e.DB, f.id, at(0.5)), false);
  assert.equal(await listen(e.DB, f.id, at(1.1)), true);
});

test("a feed declared every 300 s is read once in a minute's two runs", async () => {
  const decl = clone(VOLT_DECL);
  decl.capabilities.find((c) => c.watch).watch.min_poll_interval_seconds = 300;
  const { e, s, f } = await setup({ decl });
  await listen(e.DB, f.id, at(0));
  s.feedRequests = 0;
  await runEventFeeds(e.DB, e, at(0));
  await runEventFeeds(e.DB, e, at(1));
  assert.equal(s.feedRequests, 1);
});

for (const [name, bad] of [["a 500", 500], ["a non-JSON body", "<html>oops</html>"], ["a timeout", "timeout"]]) {
  test(`${name} logs nothing and counts a failure`, async () => {
    const { e, s, f } = await setup();
    await listen(e.DB, f.id, at(0));
    await runEventFeeds(e.DB, e, at(0));
    s.feed = bad;
    await runEventFeeds(e.DB, e, at(1));
    assert.equal((await logged(e)).length, 0);
    assert.equal((await feedRow(e, f.id)).failures, 1);
  });
}

test("an empty list that parses cleanly on two fetches in a row removes each item", async () => {
  const { e, s, f } = await setup();
  await listen(e.DB, f.id, at(0));
  await runEventFeeds(e.DB, e, at(0));
  s.feed = { ok: true, items: [] };
  await runEventFeeds(e.DB, e, at(1));
  e.DB.raw.prepare("UPDATE event_feeds SET due_at=? WHERE id=?").run(at(2), f.id);
  await runEventFeeds(e.DB, e, at(2));
  assert.deepEqual((await logged(e)).map((r) => r.kind), ["item.removed", "item.removed"]);
});

test("two overlapping runs on one due feed log one event", async () => {
  const { e, s, f } = await setup();
  await listen(e.DB, f.id, at(0));
  await runEventFeeds(e.DB, e, at(0));
  s.feed = feed(3, 5);
  await Promise.all([runEventFeeds(e.DB, e, at(1)), runEventFeeds(e.DB, e, at(1))]);
  assert.equal((await logged(e)).length, 1);
  assert.equal((await feedRow(e, f.id)).next_seq, 2);
});

test("a run with no change writes only the feed row", async () => {
  const { e, f } = await setup();
  await listen(e.DB, f.id, at(0));
  await runEventFeeds(e.DB, e, at(0));
  const before = (await e.DB.prepare("SELECT COUNT(*) AS n FROM event_items").first()).n;
  e.DB.raw.exec("CREATE TEMP TABLE w(n); CREATE TEMP TRIGGER wi AFTER UPDATE ON event_items BEGIN INSERT INTO w VALUES(1); END; CREATE TEMP TRIGGER wf AFTER INSERT ON feed_events BEGIN INSERT INTO w VALUES(1); END;");
  await runEventFeeds(e.DB, e, at(1));
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM w").get().n, 0);
  assert.equal((await e.DB.prepare("SELECT COUNT(*) AS n FROM event_items").first()).n, before);
  assert.equal((await feedRow(e, f.id)).last_ok_at, at(1));
});

test("a site whose listing is hidden, or whose declaration drops the watch, has its feeds ended", async () => {
  const { e, s, f } = await setup();
  e.DB.raw.prepare("INSERT INTO event_subscriptions(id, workspace_id, credential_id, feed_id, name, params_json, url_enc, url_hash, url_host, secret_enc, created_at, expires_at) VALUES('sub_1','ws_1','cred_1',?, 'n','{}','x','h','hook.example','y',?,?)").run(f.id, at(0), at(60 * 24));
  e.DB.raw.prepare("INSERT INTO webhook_deliveries(subscription_id, feed_id, seq, event_created_at) VALUES('sub_1', ?, 1, ?)").run(f.id, at(0));
  const decl = clone(VOLT_DECL);
  for (const c of decl.capabilities) delete c.watch;
  s.decl = decl;
  await syncEventFeeds(e.DB, e, at(5));
  const row = await feedRow(e, f.id);
  assert.ok(row.ended_at);
  assert.equal(row.ended_reason, "declaration_changed");
  assert.equal((await e.DB.prepare("SELECT ended_reason FROM event_subscriptions WHERE id='sub_1'").first()).ended_reason, "declaration_changed");
  assert.equal((await e.DB.prepare("SELECT COUNT(*) AS n FROM webhook_deliveries").first()).n, 0);
  await listen(e.DB, f.id, at(6));
  s.feedRequests = 0;
  await runEventFeeds(e.DB, e, at(6));
  assert.equal(s.feedRequests, 0);
});

test("endFeedsForOrigin ends with the given reason", async () => {
  const { e, f } = await setup();
  await endFeedsForOrigin(e.DB, BASE, at(1), "site_hidden");
  assert.equal((await feedRow(e, f.id)).ended_reason, "site_hidden");
});

test("pruneEvents drops week-old log rows, finished deliveries, expired subscriptions and unused OAuth clients", async () => {
  const { e, f } = await setup();
  const old = at(-8 * 24 * 60);
  const r = e.DB.raw;
  r.prepare("INSERT INTO feed_events(feed_id, seq, event_id, kind, item_key, data_json, created_at) VALUES(?,1,'fev_old','item.added','A','{}',?)").run(f.id, old);
  r.prepare("INSERT INTO feed_events(feed_id, seq, event_id, kind, item_key, data_json, created_at) VALUES(?,2,'fev_new','item.added','B','{}',?)").run(f.id, at(0));
  r.prepare("INSERT INTO webhook_deliveries(subscription_id, feed_id, seq, event_created_at, done_at) VALUES('s',?,1,?,?)").run(f.id, old, old);
  r.prepare("INSERT INTO event_subscriptions(id, workspace_id, credential_id, feed_id, name, params_json, url_enc, url_hash, url_host, secret_enc, created_at, expires_at) VALUES('sub_x','w','c',?,'n','{}','x','h','h','y',?,?)").run(f.id, old, at(-1));
  r.prepare("INSERT INTO oauth_clients(id, name, redirect_uris_json, created_at, last_used_at) VALUES('oc_old','A','[]',?,NULL)").run(old);
  r.prepare("INSERT INTO oauth_clients(id, name, redirect_uris_json, created_at, last_used_at) VALUES('oc_used','B','[]',?,?)").run(old, at(0));
  await pruneEvents(e.DB, at(0));
  const ids = (sql) => r.prepare(sql).all().map((x) => Object.values(x)[0]);
  assert.deepEqual(ids("SELECT event_id FROM feed_events"), ["fev_new"]);
  assert.deepEqual(ids("SELECT seq FROM webhook_deliveries"), []);
  assert.deepEqual(ids("SELECT id FROM event_subscriptions"), []);
  assert.deepEqual(ids("SELECT id FROM oauth_clients"), ["oc_used"]);
});

test("review I-5: one fetch writes at most EVENT_CHANGES_PER_FETCH changes; the rest follow next runs", async () => {
  const { e, s, f } = await setup({ envOver: { EVENT_CHANGES_PER_FETCH: "200" } });
  const many = (stock) => ({ ok: true, revision: 6, updatedAt: "2026-11-25T05:19:23.285Z", items: Array.from({ length: 450 }, (_, i) => ({ sku: "SKU-" + i, stock, price: 100, revision: 1 })) });
  s.feed = many(1);
  const run = async (m) => {
    await listen(e.DB, f.id, at(m));
    e.DB.raw.prepare("UPDATE event_feeds SET due_at=? WHERE id=?").run(at(m), f.id);
    await runEventFeeds(e.DB, e, at(m));
  };
  const items = () => e.DB.raw.prepare("SELECT COUNT(*) AS n FROM event_items WHERE feed_id=?").get(f.id).n;
  await run(0);
  assert.equal(items(), 200);
  assert.equal((await feedRow(e, f.id)).baseline_done, 0, "a baseline split over runs isn't done yet");
  await run(2);
  await run(4);
  assert.equal(items(), 450);
  assert.equal((await feedRow(e, f.id)).baseline_done, 1);
  assert.equal((await logged(e)).length, 0, "a baseline logs nothing");
  s.feed = many(2);
  await run(6);
  assert.equal((await logged(e)).length, 200);
  await run(8);
  await run(10);
  const all = await logged(e);
  assert.equal(all.length, 450);
  assert.equal(new Set(all.map((r) => r.item_key)).size, 450, "each change logged once");
  assert.deepEqual(all.map((r) => r.seq), all.map((_, i) => all[0].seq + i), "no seq gaps");
});

const runAt = async (e, f, m, opts) => {
  await listen(e.DB, f.id, at(m));
  e.DB.raw.prepare("UPDATE event_feeds SET due_at=? WHERE id=?").run(at(m), f.id);
  await runEventFeeds(e.DB, e, at(m), opts);
};

test("review M-3: a run never moves next_seq backwards over another run's events", async () => {
  const { e, f } = await setup();
  await runAt(e, f, 0);
  const before = (await feedRow(e, f.id)).next_seq;
  // While this run fetches, another run logs 3 events.
  const fetchImpl = async (url, init) => {
    e.DB.raw.prepare("UPDATE event_feeds SET next_seq=next_seq+3 WHERE id=?").run(f.id);
    return globalThis.fetch(url, init);
  };
  await runAt(e, f, 2, { fetchImpl });
  assert.equal((await feedRow(e, f.id)).next_seq, before + 3);
});

test("review M-9: a feed that suddenly empties is believed only when the next fetch agrees", async () => {
  const { e, s, f } = await setup();
  await runAt(e, f, 0);
  s.feed = { ...feed(0, 4), items: [] };
  await runAt(e, f, 2);
  assert.equal((await logged(e)).length, 0, "one empty answer logs nothing");
  s.feed = feed(0, 4);
  await runAt(e, f, 4);
  assert.equal((await logged(e)).length, 0, "the items came back: nothing happened");
  s.feed = { ...feed(0, 4), items: [] };
  await runAt(e, f, 6);
  await runAt(e, f, 8);
  assert.deepEqual((await logged(e)).map((r) => r.kind), ["item.removed", "item.removed"]);
});

test("review M-10: one bad declaration read doesn't end a site's feeds; two in a row do", async () => {
  const { e, s, f } = await setup();
  const good = clone(s.decl);
  s.decl = { not: "a declaration" };
  await syncFeedsForOrigin(e.DB, e, BASE, at(1));
  assert.equal((await feedRow(e, f.id)).ended_at, null);
  s.decl = good;
  await syncFeedsForOrigin(e.DB, e, BASE, at(2));
  s.decl = { not: "a declaration" };
  await syncFeedsForOrigin(e.DB, e, BASE, at(3));
  assert.equal((await feedRow(e, f.id)).ended_at, null, "a good read in between starts the count again");
  await syncFeedsForOrigin(e.DB, e, BASE, at(4));
  assert.equal((await feedRow(e, f.id)).ended_reason, "declaration_invalid");
});
