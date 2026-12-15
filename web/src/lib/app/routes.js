// The app's canonical addresses (refine design §5.3) and the permanent redirects from the old ones.
// Push notifications, receipts and callbacks already sent point at old URLs, so these stay forever.
// /app/overview → /app is added when the Dashboard moves to /app (Task 10); /app/list and
// /app/capabilities stay client pages (MovedTo) because they need the last-opened site.
export const LEGACY_REDIRECTS = [
  { source: "/app/wait", destination: "/app/waits/new", permanent: true },
  { source: "/app/wait/new", destination: "/app/waits/new", permanent: true },
  { source: "/app/wait/:id", destination: "/app/waits/:id", permanent: true },
  { source: "/app/watches", destination: "/app/waits", permanent: true },
  { source: "/app/watches/:id", destination: "/app/waits/:id", permanent: true },
  { source: "/app/watches/:id/event/:eid", destination: "/app/waits/:id/alert/:eid", permanent: true },
  { source: "/app/trip", destination: "/app/tour", permanent: true },
  { source: "/app/activity", destination: "/app/settings#activity", permanent: true },
  { source: "/app", has: [{ type: "query", key: "add", value: "1" }], destination: "/app/add-site", permanent: true },
];

export const waitUrl = (id) => `/app/waits/${encodeURIComponent(id)}`;
export const alertUrl = (watchId, eventId) => `/app/waits/${encodeURIComponent(watchId)}/alert/${encodeURIComponent(eventId)}`;
