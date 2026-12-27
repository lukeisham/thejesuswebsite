-- Need: the Mobile Multi Dimensional Diagram (MMDD) is several hidden diagrams
-- that must look like one, so each subfield needs a place in the whole.
-- Fix: add mmdd_subfields, and register each subfield that a position already
-- names. api/routes/mmdd.js refuses a position in an unregistered subfield.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the same table from database/schema.sql.

CREATE TABLE IF NOT EXISTS mmdd_subfields (
    key   TEXT PRIMARY KEY CHECK (key <> '' AND key NOT GLOB '*[^a-z0-9-]*'),
    title TEXT NOT NULL CHECK (trim(title) <> ''),
    x     INTEGER NOT NULL DEFAULT 0 CHECK (typeof(x) = 'integer'),
    y     INTEGER NOT NULL DEFAULT 0 CHECK (typeof(y) = 'integer'),
    z     INTEGER NOT NULL DEFAULT 0 CHECK (typeof(z) = 'integer')
);

INSERT OR IGNORE INTO mmdd_subfields (key, title)
SELECT DISTINCT subfield, subfield FROM mmdd_nodes;
