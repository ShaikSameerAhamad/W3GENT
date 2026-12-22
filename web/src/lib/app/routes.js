// The app's canonical addresses (refine design §5.3) and the permanent redirects from the old ones.
// Push notifications, receipts and callbacks already sent point at old URLs, so these stay forever.
// /app/list and /app/capabilities stay client pages (MovedTo) because they need the last-opened site.

// The Dashboard's address is the home address (owner, 23 Dec 2026). Its page file stays in /app, inside the
// app's layout, so "/" is served from there and an open chat survives moving between pages.
export const HOME = "/";
export const HOME_REWRITE = { source: HOME, destination: "/app" };
// The router can report the rewritten page under either name; the app compares only this one.
export const homePath = (path) => (!path || path === "/app" || path === "/app/" ? HOME : path);

export const LEGACY_REDIRECTS = [
  { source: "/app/wait", destination: "/app/waits/new", permanent: true },
  { source: "/app/wait/new", destination: "/app/waits/new", permanent: true },
  { source: "/app/wait/:id", destination: "/app/waits/:id", permanent: true },
  { source: "/app/watches", destination: "/app/waits", permanent: true },
  { source: "/app/watches/:id", destination: "/app/waits/:id", permanent: true },
  { source: "/app/watches/:id/event/:eid", destination: "/app/waits/:id/alert/:eid", permanent: true },
  { source: "/app/trip", destination: "/app/tour", permanent: true },
  { source: "/app/activity", destination: "/app/settings#activity", permanent: true },
  { source: "/app/overview", destination: HOME, permanent: true },
  { source: "/app/sites", destination: HOME, permanent: true },
  { source: "/app", has: [{ type: "query", key: "add", value: "1" }], destination: "/app/add-site", permanent: true },
  // Temporary, so the choice can change without browsers having cached it.
  { source: "/app", destination: HOME, permanent: false },
];

export const waitUrl = (id) => `/app/waits/${encodeURIComponent(id)}`;
export const alertUrl = (watchId, eventId) => `/app/waits/${encodeURIComponent(watchId)}/alert/${encodeURIComponent(eventId)}`;
