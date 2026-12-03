// The browser's copy of the Worker's feed shapes (worker/src/watch-core.js feedItems); tests keep
// the two identical.
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// A feed is an array of items, { items: [...] }, or a JSON Feed (jsonfeed.org): there an item is
// named by its `id`, its numbers are in `_w3gent` (the format's custom extension) and
// date_modified is the source time. Nothing else of a JSON Feed item is read.
export function feedItems(feed) {
  const items = Array.isArray(feed) ? feed : Array.isArray(feed?.items) ? feed.items : null;
  if (!items) return null;
  if (!(typeof feed.version === "string" && feed.version.startsWith("https://jsonfeed.org/version/"))) return { items, top: Array.isArray(feed) ? {} : feed };
  return {
    top: {},
    items: items.filter(isObj).map((it) => {
      const own = isObj(it._w3gent) ? it._w3gent : {};
      return { ...own, id: it.id, ...(it.date_modified === undefined ? {} : { updatedAt: it.date_modified }) };
    }),
  };
}
