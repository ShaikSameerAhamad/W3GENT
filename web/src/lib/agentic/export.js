// The settings a developer pastes into their own site so it may call another site's network,
// in the same shape Cognizant's check_partner.mjs suggests. W3GENT never writes to anyone's site.
export function buildConnectionExport(from, to) {
  return {
    linksJson: { version: 1, networks: { [from.networkName]: { [to.networkName]: to.networkUrl } } },
    allowedPeers: [to.origin],
    toolRef: to.networkUrl,
    linkLabel: { [to.networkUrl]: to.label },
    writesNote: `If your site needs to start bookings or other writes on ${to.origin}, ask its owner to add ${from.origin} to the allowed callers in its bridge (bridge/callers.js on sites built with Cognizant's agentify skill).`,
  };
}
