/* W3GENT's service worker: shows watch alerts and opens them. It caches nothing and runs no
   agents. A notification only ever opens a W3GENT watch page on this origin. */
"use strict";

function safeUrl(raw) {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) return null;
  let u;
  try {
    u = new URL(raw, self.location.origin);
  } catch {
    return null;
  }
  if (u.origin !== self.location.origin) return null;
  return u.pathname === "/app/watches" || u.pathname.startsWith("/app/watches/") ? u.href : null;
}

function notificationFrom(data) {
  const text = (v, max) => (typeof v === "string" && v ? v.slice(0, max) : null);
  const d = data && typeof data === "object" ? data : {};
  return {
    title: text(d.title, 120) || "W3GENT",
    options: {
      body: text(d.body, 300) || "A watch changed. Open W3GENT to see it.",
      tag: text(d.tag, 64) || "w3gent",
      icon: "/brand/icon-colour.svg",
      data: { url: safeUrl(d.url) ? d.url : "/app/watches" },
    },
  };
}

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

// Take control of open W3GENT tabs as soon as notifications are turned on.
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// A tab already showing this alert is focused; otherwise a new window opens. Other W3GENT tabs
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
