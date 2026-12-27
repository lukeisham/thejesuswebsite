-- Need: the site has no measure of how fast pages are for real visitors.
-- Fix: a table with one row per page load, holding the three speed values and
-- the path. It holds nothing about the visitor.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same table from database/schema.sql.

CREATE TABLE IF NOT EXISTS web_vitals (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    page        TEXT NOT NULL,
    lcp_ms      REAL,
    cls         REAL,
    inp_ms      REAL,
    recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_web_vitals_recorded_at ON web_vitals (recorded_at);
