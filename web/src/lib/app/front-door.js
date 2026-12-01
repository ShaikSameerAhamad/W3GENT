// Where /app takes a person (design §5): their own verified site first, then their watches, then a
// site they follow, then onboarding. `lastSiteId` comes from localStorage and may be stale.
export function frontDoor({ sites, lastSiteId, hasWatches }) {
  const list = Array.isArray(sites) ? sites : [];
  const last = list.find((s) => s.id === lastSiteId) ?? null;
  const verified = list.filter((s) => s.verified);
  if (verified.length) return { kind: "site", siteId: (last?.verified ? last : verified[0]).id };
  if (hasWatches) return { kind: "watches" };
  if (list.length) return { kind: "site", siteId: (last ?? list[0]).id };
  return { kind: "onboarding" };
}
