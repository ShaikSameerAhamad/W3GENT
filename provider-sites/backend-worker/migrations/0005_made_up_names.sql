-- Made-up phone names in the demo catalogue (23 Dec 2026). SKUs, prices, stock and revisions stay as they are,
-- so waits, links and receipts keep working.
UPDATE parts SET
  name=REPLACE(REPLACE(REPLACE(REPLACE(name,'Pixel 7a','Zorvane 7A'),'Galaxy S22','Tavrio S22'),'iPhone 13','Quellix 13'),'OnePlus 11','Pexalo 11'),
  description=REPLACE(REPLACE(REPLACE(REPLACE(description,'Pixel 7a','Zorvane 7A'),'Galaxy S22','Tavrio S22'),'iPhone 13','Quellix 13'),'OnePlus 11','Pexalo 11');
