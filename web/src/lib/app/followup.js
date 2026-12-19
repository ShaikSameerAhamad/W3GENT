// The action an alert offers. A watch linked to a site uses that site's action; a watch started in
// the chat has no site record yet, so it uses the same provider's action, matched by bridge origin.
export function followupFor(watch, capabilities) {
  if (!watch?.followupAction || !Array.isArray(capabilities)) return null;
  const mine = (c) => c.actionName === watch.followupAction;
  if (watch.siteId) return capabilities.find((c) => mine(c) && c.siteId === watch.siteId) ?? null;
  const origin = watch.provider?.origin;
  return capabilities.find((c) => mine(c) && typeof c.bridgeUrl === "string" && c.bridgeUrl.startsWith(origin + "/")) ?? null;
}
