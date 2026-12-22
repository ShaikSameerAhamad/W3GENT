// The waiting front door's rules: which examples exist (real items only: no practice parts), and
// where a journey stands. The provider addresses can be set at build time (used by browser tests).
export function waitExamples({ shop, repair } = {}) {
  return [
    {
      id: "part",
      provider: shop || "https://voltparts-agentic.vercel.app",
      title: "Zorvane 7A battery back in stock",
      who: "VoltParts",
      about: "Alerts when the shop restocks it",
      field: "stock",
      op: "gt",
      value: 0,
      item: "BAT-PXL7A-01",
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
      title: "Zorvane 7A screen back in stock",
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

const NAMES = { "BAT-PXL7A-01": "Zorvane 7A battery", "SCR-PXL7A-01": "Zorvane 7A screen" };
export const itemName = (key) => (Object.hasOwn(NAMES, String(key)) ? NAMES[String(key)] : String(key));

// The example a watch is, when it is exactly that wait; otherwise the watch speaks for itself.
export function matchExample(watch, examples) {
  return examples.find((x) => x.provider === watch.provider.origin && x.field === watch.field && x.op === watch.op && x.value === watch.value && x.item === watch.itemValue) ?? null;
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

// The examples, with the provider addresses this build was given (browser tests use local shops).
// Compare may offer the two-site wait only when the two sites compared are the pair it builds (part + slot).
export function pairWaitHref(origins, examples = EXAMPLES) {
  const want = ["part", "slot"].map((id) => examples.find((x) => x.id === id)?.provider);
  const got = [...new Set(origins ?? [])];
  return got.length === 2 && want.every((o) => o && got.includes(o)) ? "/app/waits/new?pair=1" : null;
}

export const EXAMPLES = waitExamples({ shop: process.env.NEXT_PUBLIC_DEMO_SHOP, repair: process.env.NEXT_PUBLIC_DEMO_REPAIR });

// What a typed address means: an https origin (http only for this computer, used in tests).
export function originOf(input) {
  const text = String(input ?? "").trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(text) ? text : "https://" + text);
    return u.hostname.includes(".") || u.hostname === "localhost" ? u.origin : null;
  } catch {
    return null;
  }
}
