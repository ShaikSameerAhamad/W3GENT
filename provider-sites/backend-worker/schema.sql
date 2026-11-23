-- D1 w3gent_voltparts (ab1b14dc-069a-4a51-be47-9f2df34539f9) — schema read 2026-11-23, no rows
CREATE TABLE meta (key TEXT PRIMARY KEY,value TEXT);
CREATE TABLE parts (sku TEXT PRIMARY KEY,name TEXT NOT NULL,category TEXT NOT NULL,device_id TEXT NOT NULL,price INTEGER NOT NULL,stock INTEGER NOT NULL CHECK(stock>=0),description TEXT NOT NULL,kind TEXT,visual TEXT,revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
CREATE TABLE reservations (id TEXT PRIMARY KEY,proof TEXT NOT NULL,sku TEXT NOT NULL,quantity INTEGER NOT NULL,total INTEGER NOT NULL,contact_name TEXT NOT NULL,contact_email TEXT NOT NULL,idempotency TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL);
CREATE TABLE stock_events(id INTEGER PRIMARY KEY AUTOINCREMENT,sku TEXT,previous_stock INTEGER,next_stock INTEGER,changed_at TEXT);
-- D1 w3gent_mendwell (34a2d7e9-7a0c-484a-9c9f-1145b1e3a3e6)
CREATE TABLE appointments(id TEXT PRIMARY KEY,proof TEXT NOT NULL,service_id TEXT NOT NULL,device_id TEXT NOT NULL,slot_at TEXT NOT NULL UNIQUE,customer_name TEXT NOT NULL,customer_email TEXT NOT NULL,idempotency TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL);
