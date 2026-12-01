// How W3GENT names a site to people: the brand its manifest declares (without a trailing "Agent",
// since the site is named, not its assistant), else its network name, else its origin.
export function siteDisplayName(site) {
  const brand = typeof site?.snapshot?.brand === "string" ? site.snapshot.brand.trim() : "";
  const clean = brand.replace(/\s+agent$/i, "").trim();
  return clean || brand || site?.networkName || site?.origin || "";
}
