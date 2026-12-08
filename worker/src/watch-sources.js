// Watches on shops that published no W3GENT file (Open 3): a WooCommerce shop's public Store API
// (no key) is read for one product, and its answer becomes the feed shape the watch engine already
// reads: { items: [{ slug, price, in_stock }] }. Anything unexpected is refused, never guessed:
// a wrong number would send a false alert.
import { unsafeHost } from "./safe-fetch.js";

const SLUG = /^[a-z0-9%_-]{1,200}$/;
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

// "https://shop.example/product/<slug>/" (the WooCommerce product page), with any path before it.
export function parseShopUrl(url, { allowLoopback = false } = {}) {
  let u;
  try {
    u = new URL(String(url).trim());
  } catch {
    return null;
  }
  const loopback = allowLoopback && (u.hostname === "127.0.0.1" || u.hostname === "localhost");
  if (!(u.protocol === "https:" || (loopback && u.protocol === "http:"))) return null;
  if (u.username || u.password || (!loopback && unsafeHost(u.hostname))) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts.length < 2 || parts[parts.length - 2].toLowerCase() !== "product") return null;
  const slug = parts[parts.length - 1].toLowerCase();
  return SLUG.test(slug) ? { origin: u.origin, slug } : null;
}

export const shopFeedUrl = ({ origin, slug }) => `${origin}/wp-json/wc/store/v1/products?slug=${slug}`;

const decode = (s) =>
  String(s)
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") {
        const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
      }
      return NAMED[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

// text: the Store API's answer to ?slug=<slug>. origin: the shop, so a page address elsewhere is
// never offered. Returns { ok, feed, name, pageUrl, currency } or { ok: false, reason }.
export function shopFeed(text, slug, origin = null) {
  const no = (reason) => ({ ok: false, reason });
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    return no("not_readable");
  }
  if (!Array.isArray(list)) return no("not_readable");
  if (!list.length) return no("not_found");
  if (list.some((p) => p === null || typeof p !== "object")) return no("not_readable");
  // A shop that ignores ?slug= answers with its whole list: only the asked product counts.
  const p = list.find((x) => String(x.slug).toLowerCase() === slug);
  if (!p) return no("not_found");
  if (p.type !== "simple" || (p.prices && p.prices.price_range != null)) return no("price_range");
  const prices = p.prices;
  const unit = prices?.currency_minor_unit;
  if (!prices || !Number.isInteger(unit) || unit < 0 || unit > 4) return no("not_readable");
  if (typeof prices.price !== "string" || !/^\d{1,15}$/.test(prices.price)) return no("not_readable");
  if (typeof p.is_in_stock !== "boolean") return no("not_readable");
  const price = Number((Number(prices.price) / 10 ** unit).toFixed(unit));
  const own = origin ?? (() => {
    try {
      return new URL(p.permalink).origin;
    } catch {
      return null;
    }
  })();
  let pageUrl = null;
  try {
    const u = new URL(p.permalink);
    if (u.origin === own && (u.protocol === "https:" || u.protocol === "http:")) pageUrl = u.href;
  } catch {}
  if (!pageUrl && own) pageUrl = `${own}/product/${slug}/`;
  // "Available on backorder" is reported as in stock; for a person waiting for stock it isn't.
  const inStock = p.is_in_stock && p.is_on_backorder !== true ? 1 : 0;
  return {
    ok: true,
    feed: JSON.stringify({ items: [{ slug, price, in_stock: inStock }] }),
    name: decode(typeof p.name === "string" && p.name ? p.name : slug) || slug,
    pageUrl,
    currency: typeof prices.currency_code === "string" && /^[A-Za-z]{3}$/.test(prices.currency_code) ? prices.currency_code.toUpperCase() : null,
    unit,
  };
}

// A price as the shop shows it: its currency code and every decimal ("USD 19.50", "JPY 4999").
export function shopMoney(value, currency, unit) {
  const n = Number(value);
  const text = Number.isInteger(unit) && unit >= 0 && unit <= 4 ? n.toFixed(unit) : String(n);
  return currency ? `${currency} ${text}` : text;
}

const OP_WORDS = { lt: "below", lte: "at or below", equals: "exactly", gte: "at or above", gt: "above" };
// A shop watch in plain words, for its card, its alert and the push: never "in_stock == 1".
export function shopDescribe({ providerName, itemName, field, op, value, currency, unit }) {
  const condition = field === "in_stock" ? (value ? "back in stock" : "out of stock") : `price ${OP_WORDS[op] ?? op} ${shopMoney(value, currency, unit)}`;
  return { title: `${providerName}: ${itemName}, ${condition}`, condition };
}
