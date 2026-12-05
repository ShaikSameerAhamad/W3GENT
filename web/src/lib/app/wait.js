// The waiting front door's rules: which examples exist, which demo item a new wait takes, and
// where a journey stands. The provider addresses can be set at build time (used by browser tests).
export function waitExamples({ shop, repair } = {}) {
  return [
    {
      id: "part",
      provider: shop || "https://voltparts-agentic.vercel.app",
      title: "Pixel 7a battery back in stock",
      who: "VoltParts",
      about: "About a minute to see it work",
      field: "stock",
      op: "gt",
      value: 0,
      demoItem: true,
    },
    {
      id: "slot",
      provider: repair || "https://mendwell-agentic.vercel.app",
      title: "A repair slot within 2 days",
      who: "Mendwell",
      about: "Screen and battery repairs",
      field: "days_to_next_slot",
      op: "lte",
      value: 2,
      item: "battery",
    },
    // The trip's wait: the shop's real sold-out screen. Not offered on the first screen.
    {
      id: "screen",
      provider: shop || "https://voltparts-agentic.vercel.app",
      title: "Pixel 7a screen back in stock",
      who: "VoltParts",
      about: "Alerts when the shop restocks it",
      field: "stock",
      op: "gt",
      value: 0,
      item: "SCR-PXL7A-01",
      hidden: true,
    },
  ];
}

export const isDemoItem = (key) => /^DEMO-/.test(String(key));

// A demo item that is out of stock now, so this wait has something to wait for.
export function pickDemoItem(items, field, random = Math.random) {
  const free = (items || []).filter((i) => isDemoItem(i.key) && i.values?.[field] === 0);
  return free.length ? free[Math.floor(random() * free.length)] : null;
}

export const itemName = (key) => (/^DEMO-PXL7A-/.test(String(key)) ? "Pixel 7a battery" : String(key));

// The example a watch is, when it is exactly that wait; otherwise the watch speaks for itself.
export function matchExample(watch, examples) {
  return examples.find((x) => x.provider === watch.provider.origin && x.field === watch.field && x.op === watch.op && x.value === watch.value && (x.demoItem ? isDemoItem(watch.itemValue) : x.item === watch.itemValue)) ?? null;
}

// From a watch's alerts (newest first). A confirmed one finishes the journey for good.
export function stage(events) {
  if (events?.some((e) => e.latestAttempt?.status === "confirmed")) return "done";
  const e = events?.[0];
  if (!e) return "waiting";
  return e.latestAttempt?.status === "unknown" ? "unknown" : "alert";
}

// What the provider's own declaration lets people watch with this field, or null.
export function watchBlock(declaration, origin, field) {
  const list = declaration?.provider?.origin === origin && Array.isArray(declaration.capabilities) ? declaration.capabilities : [];
  return list.find((c) => c?.effect === "read" && c.watch?.safe_fields?.some((f) => f.name === field))?.watch ?? null;
}

// A daily count of how far people get. Never in the way.
export function countStep(step, fetchImpl = (...a) => fetch(...a)) {
  return fetchImpl("/api/stats/step", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step }) }).catch(() => null);
}
