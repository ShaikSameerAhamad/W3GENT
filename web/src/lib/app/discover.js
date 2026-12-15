// Discover's filters over W3GENT's open index (refine design §7.1). The category list must equal the
// Worker's (worker/src/listing-tags.js); a root test checks it.
export const CATEGORIES = Object.freeze(["Shopping", "Repair & services", "Travel", "Health", "Finance", "Legal", "Security", "Developer tools", "Other"]);

const inSource = (e, source) =>
  source === "listed" ? e.sources?.includes("listed") : source === "directory" ? !e.sources?.includes("listed") : source === "nanda" ? Boolean(e.nanda?.listed) : true;

export function filterIndex(entries, { q = "", category = null, source = "all" } = {}) {
  const needle = q.trim().toLowerCase();
  const matches = (e) => !needle || [e.name, e.description, ...(e.capabilities ?? [])].some((t) => String(t ?? "").toLowerCase().includes(needle));
  const base = (entries ?? []).filter((e) => inSource(e, source) && matches(e));
  return { shown: category ? base.filter((e) => e.category === category) : base, uncategorised: base.filter((e) => !e.category).length };
}
