// Shared types and words for watches (Worker shapes, Plan 6 Task 3).
export type Watch = {
  id: string;
  // null for a watch started from another site's window that this workspace's records don't hold.
  siteId: string | null;
  capabilityId: string | null;
  // The host of the site whose visitor started it in W3GENT's window (Plan 7), or null.
  requestedBy: string | null;
  tells?: string | null;
  // Set when this watch only alerts together with another (differentiator 4).
  pairId?: string | null;
  provider: { name: string; origin: string };
  actionName: string;
  followupAction: string | null;
  feedUrl: string;
  itemKey: string;
  itemValue: string;
  field: string;
  op: "gt" | "gte" | "equals" | "lte" | "lt";
  value: number;
  cadence: number;
  status: "active" | "paused" | "withdrawn";
  lastMatch: boolean;
  lastValue: number | null;
  lastRevision: string | null;
  lastSourceTime: string | null;
  lastCheckedAt: string | null;
  lastOkAt: string | null;
  failures: number;
  lastError: string | null;
  stale: boolean;
  dueAt: string;
  createdAt: string;
  describe: { title: string; condition: string };
  // Open 3: 'woocommerce' for a shop that published no W3GENT file, with its product page and name.
  source?: "declared" | "woocommerce";
  pageUrl?: string | null;
  itemName?: string | null;
  // The shop's currency code and how many decimals its prices have (shop watches only).
  currency?: string | null;
  minorUnit?: number | null;
  // Drift Guard's fingerprints from when it started (O2); only on the single watch and its alert.
  drift?: import("@/lib/agentic/drift.js").Drift | null;
};
export type WatchEvent = { id: string; watchId: string; observed: number; revision: string | null; sourceTime: string | null; createdAt: string; pushedAt: string | null; seenAt: string | null; pairSecondary?: boolean; latestAttempt?: { status: "confirmed" | "cancelled" | "failed" | "unknown"; providerReference: string | null } | null };

export const OP_SYMBOLS: Record<string, string> = { gt: ">", gte: ">=", equals: "==", lte: "<=", lt: "<" };
export const CADENCE_WORDS: Record<number, string> = { 60: "every minute", 300: "every 5 minutes", 900: "every 15 minutes", 3600: "every hour" };

// The Worker's last check error, in plain words.
export const ERROR_WORDS: Record<string, string> = {
  http_error: "the feed answered with an error",
  not_found: "the feed wasn't found",
  timeout: "the feed took too long to answer",
  unreachable: "the feed couldn't be reached",
  redirects: "the feed redirects, which W3GENT doesn't follow",
  too_large: "the feed is larger than 256 KB",
  unsafe_url: "the feed isn't at a public HTTPS address",
  invalid_feed: "the feed isn't valid JSON in the declared shape",
  item_not_found: "the item is no longer in the feed",
  field_missing: "the item no longer has that number",
  // Open 3: a shop's product data.
  not_readable: "the shop's product data can't be read",
  price_range: "the product now has options at different prices",
  blocked: "the shop asked not to be watched",
};

export const STATUS_WORDS: Record<string, string> = {
  active: "Active",
  paused: "Paused",
  withdrawn: "Withdrawn: the provider no longer declares this feed",
};

export const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "never");

// Open 3: a shop watch, in words.
export const SHOP_LABEL = "Not declared by this shop";
export const SHOP_RECEIPT = "No receipt: you finish on the shop's page.";
export const isShop = (w: { source?: string }) => w.source === "woocommerce";
// A price as the shop shows it, the same as the Worker's push: "USD 19.50", "JPY 4999".
export const shopMoney = (value: number, currency?: string | null, unit?: number | null) => {
  const text = Number.isInteger(unit) && unit! >= 0 && unit! <= 4 ? Number(value).toFixed(unit!) : String(value);
  return currency ? `${currency} ${text}` : text;
};
// A shop watch's number in words: "in stock", "out of stock", or the price with its currency.
export const shopValue = (w: { field: string; currency?: string | null; minorUnit?: number | null }, value: number | null | undefined) =>
  value === null || value === undefined ? "—" : w.field === "in_stock" ? (value ? "in stock" : "out of stock") : shopMoney(value, w.currency, w.minorUnit);
