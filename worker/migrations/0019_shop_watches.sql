-- Open 3: watches on shops that published no W3GENT file, read from WooCommerce's public Store API.
-- source: 'declared' (the provider's own declaration) or 'woocommerce'. page_url: the shop's own
-- product page, where an alert sends the person. item_name: the product's name as the shop gave it.
ALTER TABLE watches ADD COLUMN source TEXT NOT NULL DEFAULT 'declared';
ALTER TABLE watches ADD COLUMN page_url TEXT;
ALTER TABLE watches ADD COLUMN item_name TEXT;
-- currency and minor_unit: the shop's currency code and how many decimals its prices have, so a
-- price is always shown as the shop shows it (USD 19.50, not 19.5).
ALTER TABLE watches ADD COLUMN currency TEXT;
ALTER TABLE watches ADD COLUMN minor_unit INTEGER;
