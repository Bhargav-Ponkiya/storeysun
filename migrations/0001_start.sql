-- List prices for every flat, filled from the building files by scripts/seed.ts.
CREATE TABLE flats (
  building TEXT NOT NULL,
  id TEXT NOT NULL,
  floor INTEGER NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  status TEXT NOT NULL CHECK (status IN ('available', 'reserved', 'sold')),
  PRIMARY KEY (building, id)
) WITHOUT ROWID;

-- One row per visitor who changed something on the sales desk. The id is random; nothing about the person is kept.
CREATE TABLE demos (
  id TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX demos_by_expiry ON demos (expires);

CREATE TABLE changes (
  demo TEXT NOT NULL REFERENCES demos (id) ON DELETE CASCADE,
  building TEXT NOT NULL,
  flat TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  status TEXT NOT NULL CHECK (status IN ('available', 'reserved', 'sold')),
  PRIMARY KEY (demo, building, flat),
  FOREIGN KEY (building, flat) REFERENCES flats (building, id) ON DELETE CASCADE
) WITHOUT ROWID;

-- How many AI searches were made each day, to stay inside the free limit.
CREATE TABLE ai_use (
  day TEXT PRIMARY KEY,
  calls INTEGER NOT NULL
) WITHOUT ROWID;
