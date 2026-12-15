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
    // The watch button ships with differentiator 5; until then the step says how people watch items.
    next: w.watching == null && !w.rootOnly ? { label: "How people watch your items", href: "/app/docs#watchable" } : null,
  };
  const hooked = Boolean(a.calls.hook?.installed);
  const calls = {
    source: hooked ? "Through W3GENT and your hook" : "Through W3GENT",
    value: a.calls.total ? String(a.calls.total) : "—",
    delta: deltaLine(a.calls.total, a.calls.previousTotal, a.days),
    line: a.calls.total ? (hooked ? "calls counted" : "calls through W3GENT") : hooked ? "No calls yet" : "No calls through W3GENT yet",
    next: a.calls.total ? null : { label: "Share an action", href: "actions#shares" },
  };
  const { alerts, receipts } = a.alerts;
  // A rate only from counts at or above the floor: never a made-up 0%.
  const conversion = {
    value: alerts != null && receipts != null ? `${Math.round((receipts / alerts) * 100)}%` : "—",
    delta: null,
    line: w.rootOnly ? "Shown for sites at the root of their origin" : alerts == null ? "Fewer than 3 alerts yet" : receipts == null ? `Fewer than 3 receipts from ${alerts} alerts` : `${receipts} of ${alerts} alerts`,
    next: alerts == null && !w.rootOnly ? { label: "Declare a follow-up action", href: "health#files" } : null,
  };
  return { waiting, calls, conversion };
}

export const otherSitesLine = (n) => (n === 1 ? "1 site with fewer than 3 calls" : `${n} sites with fewer than 3 calls each`);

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

export function siteEventLine(e) {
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
    .map(siteEventLine)
    .filter(Boolean)
    .slice(0, 5);
}

// A receipt's evidence (design 7.15): what was true when the visitor confirmed, with the watched field.
export function evidenceLine(r) {
  const e = r?.evidence;
  if (!e) return null;
  const parts = [e.value !== null && e.value !== undefined ? `${r.field || "value"} ${e.value}` : "value not recorded"];
  if (e.revision) parts.push(`revision ${e.revision}`);
  if (e.sourceTime) parts.push(`source time ${e.sourceTime}`);
  if (e.declarationHash) parts.push(`declaration ${String(e.declarationHash).slice(0, 12)}`);
  return "Seen at confirm: " + parts.join(" · ");
}
