-- The waiting front door (4 Dec 2026): ten demo parts, out of stock until W3GENT's demo restocks one.
-- Used by VoltParts only; harmless rows in the other site's database.
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<10)
INSERT OR IGNORE INTO parts(sku,name,category,device_id,price,stock,description,kind,visual,revision,updated_at)
SELECT 'DEMO-PXL7A-'||substr('0'||i,-2),'Pixel 7a replacement battery (demo part '||i||')','Demo','PXL7A',1250,0,'Demo stock for trying W3GENT. Not a real part.','Battery','OCHRE',1,'2026-12-04T00:00:00.000Z' FROM n;
