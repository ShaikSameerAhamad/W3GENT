// The command palette's items: the open site's pages, the app's pages, and every site in the
// workspace. Filtering keeps the order and needs every typed word to match.
import { siteDisplayName } from "./site-name.js";
const siteName = (s) => siteDisplayName(s);

export function buildCommands({ sites, currentSiteId }) {
  const list = Array.isArray(sites) ? sites : [];
  const current = list.find((s) => s.id === currentSiteId);
  const items = [];
  if (current) {
    const base = `/app/s/${current.id}`;
    const n = siteName(current);
    items.push(
      { id: "site-overview", label: "Overview", hint: n, href: base },
      { id: "site-waiting", label: "Who's waiting", hint: n, href: base + "/waiting" },
      { id: "site-callers", label: "Callers", hint: n, href: base + "/callers" },
      { id: "site-actions", label: "Actions & kit", hint: n, href: base + "/actions" },
      { id: "site-health", label: "Health", hint: n, href: base + "/health" },
    );
  }
  items.push(
    { id: "dashboard", label: "Dashboard", hint: "Your workspace at a glance", href: "/app/overview" },
    { id: "inbox", label: "Inbox", hint: "Alerts and receipts", href: "/app/inbox" },
    { id: "watches", label: "Watches", hint: "Your watches", href: "/app/watches" },
    { id: "receipts", label: "Receipts", hint: "Provider receipts", href: "/app/receipts" },
    { id: "discover", label: "Discover", hint: "Find agentic sites", href: "/app/discover" },
    { id: "compare", label: "Compare", hint: "Compare sites", href: "/app/compare" },
    { id: "docs", label: "Help & docs", hint: "How W3GENT works", href: "/app/docs" },
    { id: "settings", label: "Settings", hint: "Workspace, activity, AI model", href: "/app/settings" },
  );
  for (const s of list) items.push({ id: "open-" + s.id, label: "Open " + siteName(s), hint: s.verified ? "Your site" : "Following", href: `/app/s/${s.id}` });
  return items;
}

export function filterCommands(items, query) {
  const words = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  return items.filter((i) => {
    const text = (i.label + " " + i.hint).toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
