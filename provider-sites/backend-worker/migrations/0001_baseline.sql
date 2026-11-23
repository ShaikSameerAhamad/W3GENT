-- Baseline: the schema already live on 23 Nov 2026. IF NOT EXISTS makes applying it to the
-- existing production databases a no-op (extra empty tables in the other site are harmless).
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY,value TEXT);
CREATE TABLE IF NOT EXISTS parts (sku TEXT PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,device_id TEXT NOT NULL,price INTEGER NOT NULL,stock INTEGER NOT NULL CHECK(stock>=0),description TEXT NOT NULL,kind TEXT,visual TEXT,revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reservations (id TEXT PRIMARY KEY,proof TEXT NOT NULL,sku TEXT NOT NULL,quantity INTEGER NOT NULL,total INTEGER NOT NULL,contact_name TEXT NOT NULL,contact_email TEXT NOT NULL,idempotency TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS stock_events(id INTEGER PRIMARY KEY AUTOINCREMENT,sku TEXT,previous_stock INTEGER,next_stock INTEGER,changed_at TEXT);
CREATE TABLE IF NOT EXISTS appointments(id TEXT PRIMARY KEY,proof TEXT NOT NULL,service_id TEXT NOT NULL,device_id TEXT NOT NULL,slot_at TEXT NOT NULL UNIQUE,customer_name TEXT NOT NULL,customer_email TEXT NOT NULL,idempotency TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL);
