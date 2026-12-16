// The Dashboard, worked out only from the workspace's real records (refine design §6). Pure: the
// page fetches; this decides what to show. Nothing here has a default number.
import { siteEventLine } from "./analytics.js";

const SINCE_MAX = 8;
const newestFirst = (a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0);

export function dashboardModel({ inbox, watches, receipts, sites, siteEvents = [], lastVisit = null, tourDone = false, dismissedGetStarted = false }) {
  const ws = watches ?? [];
  const rc = receipts ?? [];
  const mine = (sites ?? []).filter((s) => s.verified);
  const waiting = inbox?.waiting ?? [];
  const latest = inbox?.latest ?? [];
  const isNew = (at) => Boolean(lastVisit) && at > lastVisit;

  const since = [
    ...latest.map((x) =>
      x.kind === "alert"
        ? { kind: "alert", title: x.title, detail: x.provider, at: x.createdAt, href: x.url }
        : { kind: "receipt", title: x.summary ? `Receipt from ${x.provider}: ${x.summary}` : `Receipt from ${x.provider}`, detail: x.reference ?? "", at: x.createdAt, href: x.url },
    ),
    ...siteEvents.flatMap(({ siteId, siteName, events }) =>
      (events ?? []).map((e) => ({ e, line: siteEventLine(e) })).filter((x) => x.line).map(({ e, line }) => ({ kind: "site", title: `${siteName}: ${line}`, detail: "", at: e.at, href: `/app/s/${siteId}` })),
    ),
  ]
    .sort(newestFirst)
    .slice(0, SINCE_MAX)
    .map((s) => ({ ...s, isNew: isNew(s.at) }));

  const items = [
    { key: "wait", done: ws.length > 0 },
    { key: "confirm", done: rc.length > 0 },
    { key: "tour", done: Boolean(tourDone) },
    { key: "site", done: mine.length > 0 },
  ];
  return {
    empty: ws.length === 0 && rc.length === 0 && (sites ?? []).length === 0 && latest.length === 0 && waiting.length === 0,
    counts: { waitsRunning: ws.filter((w) => w.status === "active").length, needsYou: waiting.length, receipts: rc.length, mySites: mine.length },
    callout: waiting.length ? [...waiting].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] : null,
    since,
    getStarted: { items, show: !dismissedGetStarted && !items.every((i) => i.done) },
  };
}
