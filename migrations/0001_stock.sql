-- One row per cushion that is held, reserved for a checkout, or sold. No row means available.
CREATE TABLE stock (
  slug TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK (state IN ('held', 'reserved', 'sold')),
  basket TEXT,
  session TEXT,
  until INTEGER,
  wp_told INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL
);
CREATE INDEX stock_session ON stock (session);

-- Stripe event ids already handled, so a repeated delivery changes nothing.
CREATE TABLE seen_events (id TEXT PRIMARY KEY);
