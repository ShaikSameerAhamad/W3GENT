// A site's shares, matched by the network they were made from (not by today's capability records:
// a share keeps working after its site stops declaring the action, so it must stay listed to be revoked).
export const sharesOfSite = (shares, site) => (Array.isArray(shares) ? shares.filter((s) => s?.provider?.networkUrl === site?.networkUrl) : []);
