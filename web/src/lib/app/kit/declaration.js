// w3gent.json (owner design 10.4): the W3GENT declaration, closed by default. Reads may be reused,
// writes may not, and no site may embed anything until the owner says so.
export function declarationFor({ site, name, caps, choices = {} }) {
  const { reuse = {}, watch = null } = choices;
  return {
    $schema: "https://w3gent.vercel.app/community/schemas/capabilities.v1.schema.json",
    version: "w3gent.capabilities/v1",
    provider: { name: name.slice(0, 100), origin: site.origin, network_url: site.networkUrl },
    capabilities: caps.map((c) => ({
      action_name: c.actionName,
      effect: c.effect,
      reuse: reuse[c.actionName] ?? (c.effect === "read" ? "read" : "none"),
      embed_origins: [],
      ...(c.description ? { description: c.description.slice(0, 300) } : {}),
      ...(watch && watch.actionName === c.actionName && c.effect === "read" && watch.fields?.length
        ? { watch: { feed_url: watch.feedUrl, item_key: watch.itemKey, safe_fields: watch.fields.map((f) => ({ name: f, type: "number" })), min_poll_interval_seconds: 60 } }
        : {}),
    })),
  };
}
