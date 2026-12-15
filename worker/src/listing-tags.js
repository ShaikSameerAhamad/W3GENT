// Discover's capability tags and categories (refine design §7.1). Tags come only from a listed
// site's own declared action names; descriptions are never used, so nothing is invented.
export const CATEGORIES = Object.freeze(["Shopping", "Repair & services", "Travel", "Health", "Finance", "Legal", "Security", "Developer tools", "Other"]);
const MAX_TAGS = 6;
// A leading read verb says nothing the tag needs ("get_part_availability" → "part availability").
const READ_VERBS = new Set(["get", "list", "read", "fetch", "check", "find", "search", "query", "lookup"]);

function tagOf(cap) {
  let words = String(cap.actionName || "").toLowerCase().split(/[_\-\s]+/).filter(Boolean);
  if (cap.effect === "read" && READ_VERBS.has(words[0])) words = words.slice(1);
  if (!words.length) return null;
  const text = words.join(" ");
  const tag = text[0].toUpperCase() + text.slice(1);
  return cap.watch ? "Live " + text : tag;
}

export function capabilityTags(declaration) {
  const out = [];
  const seen = new Set();
  for (const cap of Object.values(declaration?.capabilities ?? {})) {
    const t = tagOf(cap);
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
    if (out.length === MAX_TAGS) break;
  }
  return out;
}
