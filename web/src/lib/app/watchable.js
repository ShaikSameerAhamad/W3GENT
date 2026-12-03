// The /watchable generator: a w3gent.json with a watch block. When the site already publishes one,
// the block is added to it (only an entry that isn't listed or is a read), never replacing it.
import { declarationFor } from "./kit/declaration.js";

const VERSION = "w3gent.capabilities/v1";
const KEYS = ["$schema", "version", "provider", "capabilities", "events"];
const ACTION = /^[a-z][a-z0-9_]{0,63}$/;
const originOf = (url) => {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
};

export function addWatch({ existing, name, origin, networkUrl, actionName, feedUrl, itemKey, fields }) {
  const no = (reason) => ({ ok: false, reason });
  if (existing?.status === "unavailable" || !existing) return no("existing_unavailable");
  if (existing.status === "invalid") return no("existing_invalid");
  const old = existing.status === "found" ? existing.declaration : null;
  if (old) {
    if (old.version !== VERSION || !Array.isArray(old.capabilities) || !old.provider || Object.keys(old).some((k) => !KEYS.includes(k))) return no("existing_invalid");
    if (old.provider.origin !== origin || (networkUrl && networkUrl !== old.provider.network_url)) return no("other_site");
  } else {
    if (originOf(networkUrl) !== origin) return no("network_url");
    if (!name?.trim()) return no("name");
  }
  if (originOf(feedUrl) !== origin) return no("off_origin");
  if (!ACTION.test(actionName)) return no("action_name");
  if (!itemKey || !fields?.length || fields.length > 20) return no("fields");

  const fresh = declarationFor({ site: { origin, networkUrl }, name: name?.trim() || "", caps: [{ actionName, effect: "read" }], choices: { watch: { actionName, feedUrl, itemKey, fields } } });
  if (!old) return { ok: true, declaration: fresh, replaced: false };
  const entry = old.capabilities.find((c) => c.action_name === actionName);
  if (entry && entry.effect !== "read") return no("not_a_read");
  if (!entry && old.capabilities.length >= 100) return no("full");
  const added = fresh.capabilities[0];
  const capabilities = entry ? old.capabilities.map((c) => (c === entry ? { ...c, watch: { ...added.watch, min_poll_interval_seconds: Math.max(60, c.watch?.min_poll_interval_seconds ?? 60), ...(c.watch?.followup_action ? { followup_action: c.watch.followup_action } : {}) } } : c)) : [...old.capabilities, added];
  return { ok: true, declaration: { ...old, capabilities }, replaced: Boolean(entry?.watch) };
}
