// Where /app takes a person (design §5): their own verified site first, then their Inbox (watches or
// receipts exist), then a
// site they follow, then onboarding. `lastSiteId` comes from localStorage and may be stale.
export function frontDoor({ sites, lastSiteId, hasWatches, hasReceipts = false }) {
  const list = Array.isArray(sites) ? sites : [];
  const last = list.find((s) => s.id === lastSiteId) ?? null;
  const verified = list.filter((s) => s.verified);
  if (verified.length) return { kind: "site", siteId: (last?.verified ? last : verified[0]).id };
  if (hasWatches || hasReceipts) return { kind: "inbox" };
  if (list.length) return { kind: "site", siteId: (last ?? list[0]).id };
  return { kind: "onboarding" };
}
