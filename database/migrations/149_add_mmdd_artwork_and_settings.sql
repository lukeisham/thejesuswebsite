-- Need: each MMDD diagram needs its drawing kept where a deploy does not
-- overwrite it, and the public diagram needs a switch that starts off.
-- Fix: add mmdd_artwork, one JSON drawing for each subfield, and mmdd_settings,
-- one row. api/models/mmdd.model.js alone reads and writes both.
-- Run: node api/scripts/apply-migrations.js (deploy.sh runs it on push).

CREATE TABLE IF NOT EXISTS mmdd_artwork (
    subfield TEXT PRIMARY KEY REFERENCES mmdd_subfields(key) ON DELETE CASCADE,
    artwork  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mmdd_settings (
    id     INTEGER PRIMARY KEY CHECK (id = 1),
    public INTEGER NOT NULL DEFAULT 0 CHECK (public IN (0, 1))
);

INSERT OR IGNORE INTO mmdd_settings (id, public) VALUES (1, 0);
