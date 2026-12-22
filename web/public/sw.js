/* W3GENT's service worker (design 7.15): shows alerts and opens them, and keeps exactly two files
   for when the phone is offline: the offline page and one icon. It answers only navigations to the
   Dashboard (/) and /app pages (network first, the offline page when there is no network), never an API request or any
   other page, and runs no agents. A notification only ever opens a W3GENT page on this origin. */
"use strict";

const SHELL = "w3gent-shell-v1";
const SHELL_FILES = ["/offline.html", "/brand/icon-192.png"];
const FALLBACK = "/app/inbox";

function safeUrl(raw) {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) return null;
  let u;
  try {
    u = new URL(raw, self.location.origin);
  } catch {
    return null;
  }
  if (u.origin !== self.location.origin) return null;
  const p = u.pathname;
  const ok = p === "/app/waits" || p.startsWith("/app/waits/") || p === "/app/watches" || p.startsWith("/app/watches/") || p === "/app/inbox" || p === "/app/receipts" || /^\/app\/s\/site_[0-9a-f]{12}(\/|$)/.test(p);
  return ok ? u.href : null;
}

function notificationFrom(data) {
  const text = (v, max) => (typeof v === "string" && v ? v.slice(0, max) : null);
  const d = data && typeof data === "object" ? data : {};
  return {
    title: text(d.title, 120) || "W3GENT",
    options: {
      body: text(d.body, 300) || "A watch changed. Open W3GENT to see it.",
      tag: text(d.tag, 64) || "w3gent",
      // A second alert for the same watch replaces the first and alerts again (Plan 6 minor).
      renotify: true,
      icon: "/brand/icon-192.png",
      data: { url: safeUrl(d.url) ? d.url : FALLBACK },
    },
  };
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

// Drop every other cache, then take control of open W3GENT tabs.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n !== SHELL).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.mode !== "navigate" || req.method !== "GET") return;
  let u;
  try {
    u = new URL(req.url);
  } catch {
    return;
  }
  if (u.origin !== self.location.origin || !(u.pathname === "/" || u.pathname === "/app" || u.pathname.startsWith("/app/"))) return;
  event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const n = notificationFrom(data);
  event.waitUntil(self.registration.showNotification(n.title, n.options));
});

// A tab already showing this page is focused; otherwise a new window opens. Other W3GENT tabs
// are never navigated away from what they show (and an uncontrolled one couldn't be).
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeUrl(event.notification.data && event.notification.data.url);
  if (!url) return;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const same = list.find((c) => c.url === url && "focus" in c);
      return same ? same.focus() : clients.openWindow(url);
    }),
  );
});
