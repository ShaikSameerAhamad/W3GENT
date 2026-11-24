// Before a live test, re-read the site's files the same safe way as an import (other origins
// and redirects go through the consent card) and check it still serves the network the user imported.
// A changed network must be re-imported (and reviewed) before it is tested.
export async function preflightLiveTest(site, { inspect }) {
  const now = await inspect({ base: site.base, networkName: site.networkName });
  if (!now.ok) return { ok: false, reason: now.reason, ...(now.detail ? { detail: now.detail } : {}) };
  if (now.networkHash !== site.networkHash) return { ok: false, reason: "network_changed" };
  return { ok: true };
}
