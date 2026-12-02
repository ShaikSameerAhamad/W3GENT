// The Overview's numbers (design 7.15, owner design §7.1), from the Worker's analytics answer only.
// A number that isn't there is "—" with the one step that gets it; nothing is estimated.
import { checkTitle } from "./site-health.js";

export const PALETTE = ["#e8592c", "#2f8fdc", "#c4861c", "#8f68e8"];
const OTHER = "#5f6570";
const ROOT_ONLY = "Who's waiting is shown for sites at the root of their origin, because watch feeds are declared per origin.";
const label = (caller) => (caller === "w3gent.vercel.app" ? "W3GENT" : caller === "other" ? "Other sites" : caller);
const PERIOD = { 1: "yesterday", 7: "last week", 30: "last 30 days" };

export function deltaLine(total, previous, days) {
  if (!previous) return null;
  if (total === previous) return `→ same as ${PERIOD[days] ?? "before"}`;
  const pct = Math.round((Math.abs(total - previous) / previous) * 100);
  return `${total > previous ? "↑" : "↓"} ${pct}% vs ${PERIOD[days] ?? "before"}`;
}

export function tileValues(a) {
  const w = a.waiting;
  const waiting = {
    value: w.watching == null ? "—" : String(w.watching),
    delta: w.joinedToday != null ? `↑ ${w.joinedToday} today` : null,
    line: w.rootOnly ? ROOT_ONLY : w.watching == null ? (w.hiddenItems ? "Fewer than 3 people waiting yet" : "No one is waiting yet") : "people waiting on your items",
    next: w.watching == null && !w.rootOnly ? { label: "Add a watch button", href: "actions" } : null,
  };
  const calls = {
    value: a.calls.total ? String(a.calls.total) : "—",
    delta: deltaLine(a.calls.total, a.calls.previousTotal, a.days),
    line: a.calls.total ? `calls through W3GENT` : "No calls through W3GENT yet",
    next: a.calls.total ? null : { label: "Share an action", href: "actions#shares" },
  };
  const { alerts, receipts } = a.alerts;
  const conversion = {
    value: alerts == null ? "—" : `${Math.round(((receipts ?? 0) / alerts) * 100)}%`,
    delta: null,
    line: alerts == null ? "Fewer than 3 alerts yet" : `${receipts ?? "fewer than 3"} of ${alerts} alerts`,
    next: receipts == null ? { label: "Declare a follow-up action", href: "health#files" } : null,
  };
  return { waiting, calls, conversion };
}

const weekday = (day) => {
  const d = new Date(day + "T00:00:00Z");
  return d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }) + " " + d.getUTCDate();
};

export function chartSeries(a, palette = PALETTE) {
  const named = a.calls.callers.slice(0, 4).map((c) => c.caller);
  const color = (caller) => (named.includes(caller) ? palette[named.indexOf(caller)] : OTHER);
  const showOther = a.calls.callers.length > 4 || a.calls.other.calls > 0;
  const legend = [...a.calls.callers.slice(0, 4).map((c) => ({ caller: c.caller, label: c.label ?? label(c.caller), color: color(c.caller) })), ...(showOther ? [{ caller: "other", label: "Other sites", color: OTHER }] : [])];
  let max = 0;
  const days = a.calls.byDay.map((d) => {
    const merged = new Map();
    for (const p of d.parts) {
      const k = named.includes(p.caller) ? p.caller : "other";
      merged.set(k, (merged.get(k) ?? 0) + p.n);
    }
    const parts = [...merged].map(([caller, n]) => ({ caller, label: legend.find((l) => l.caller === caller)?.label ?? label(caller), color: color(caller), n })).sort((x, y) => (x.caller === "other") - (y.caller === "other") || named.indexOf(x.caller) - named.indexOf(y.caller));
    const total = parts.reduce((s, p) => s + p.n, 0);
    max = Math.max(max, total);
    return { day: d.day, label: weekday(d.day), parts, total };
  });
  return { days, legend, max };
}

function line(e) {
  if (e.kind === "files_changed") return "Your site's files changed";
  if (e.kind === "waiting_milestone") return `${e.detail.item} reached ${e.detail.mark} people waiting`;
  if (e.kind === "new_caller") return `A new site called you: ${label(e.detail.caller)}`;
  if (e.kind === "check_failing") return `${checkTitle(e.detail.check)} started failing`;
  return null;
}

export function sinceLines(events, seenAt) {
  return (events ?? [])
    .filter((e) => !seenAt || e.at > seenAt)
    .sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0))
    .map(line)
    .filter(Boolean)
    .slice(0, 5);
}
