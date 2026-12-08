# Open 3 Task 1: real WooCommerce shops, 8 Dec 2026

The check sent one public GET per shop: first `<shop>/wp-json/wc/store/v1/products?per_page=1&type=simple` to find a product, then the request the feature makes, `?slug=<slug>`. It used no key, sent no form and placed no order.

| Shop | Request | Status | `prices.price` | `currency_minor_unit` | `price_range` | `is_in_stock` | Usable |
|------|---------|--------|----------------|-----------------------|---------------|---------------|--------|
| jococups.com | `?slug=12oz-artist-series-sandstone` | 200, 5.6 KB | "3995" (AUD) | 2 → 39.95 | null | false | yes |
| porterandyork.com | `?slug=whole-turkey-12-14lb` | 200, 4.4 KB | "115" (USD) | **0** → 115 | null | false | yes |
| nalgene.com | `?slug=four-wheeling-sticker` | 200, 5.1 KB | "500" (USD) | 2 → 5.00 | null | true | yes |
| stemsbrooklyn.com | `?slug=mini-roland-pine` | 200, 6.9 KB | "1400" (USD) | 2 → 14.00 | null | true | yes |
| bloomscape.com | `?slug=string-of-bananas` | 200, 7.3 KB | "4900" (USD) | 2 | null | false | no: `type: "variable"` (sizes at different prices; `price` is one of them) |

Also seen:
- bloomscape.com `?slug=best-sellers-subscription` answered `[]`, although the product was in the shop's list (hidden from the catalogue). That is treated as "not found".
- scrubdaddy.com `?slug=no-such-product-xyz` answered `[]`.
- Shops not on WooCommerce or with the API closed: gentlewench.com and magnatiles.com answered 404 HTML (Shopify), rootscience.com answered an HTML redirect page with status 200, and yubico.com answered 404 JSON `rest_no_route`. A few others answered 301 or 403 or didn't answer.

Result: 4 of 5 usable (at least 3 were needed). Two findings shape the build:
- `price_range` was null even for the variable product, so the adapter refuses any `type` other than `simple` when watching price or stock, as well as a non-null `price_range`.
- An HTML answer can come with status 200, so the adapter parses the body and never trusts the status alone.
