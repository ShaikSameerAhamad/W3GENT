// Whether the sites picked in Compare offer the same service. Only a category the site's owner set
// in W3GENT's open index counts; a site without one makes no claim either way (owner's test 8,
// 22 Dec 2026: VoltParts sells parts, Mendwell does repairs).

export function categoryOf(index, origin) {
  if (!Array.isArray(index)) return null;
  const hit = index.find((e) => {
    try {
      return new URL(e.url).origin === origin;
    } catch {
      return false;
    }
  });
  return typeof hit?.category === "string" && hit.category ? hit.category : null;
}

const list = (parts) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

// A sentence for the person when the categories are all known and not all the same; else null.
export function differentJobs(sites) {
  if (!Array.isArray(sites) || sites.length < 2 || sites.some((s) => !s.category)) return null;
  if (new Set(sites.map((s) => s.category)).size < 2) return null;
  return `${list(sites.map((s) => `${s.name} (${s.category})`))} don't offer the same service, so their answers aren't a like-for-like choice.`;
}
