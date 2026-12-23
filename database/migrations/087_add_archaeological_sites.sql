-- Need: an archaeological site has no record of its own, so what was dug there
-- has nowhere to go.
-- Fix: add archaeological_sites and its links to identifiers.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the same tables from database/schema.sql.

CREATE TABLE IF NOT EXISTS archaeological_sites (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    slug            TEXT UNIQUE NOT NULL,
    title           TEXT NOT NULL,
    description     TEXT,
    modern_name     TEXT,
    latitude        REAL CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    longitude       REAL CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    excavation_dates TEXT,
    excavators      TEXT,
    main_finds      TEXT,
    pleiades_number TEXT CHECK (pleiades_number NOT GLOB '*[^0-9]*'),
    image           TEXT,
    image_alt       TEXT,
    -- The place record for the same location. Deleting that record keeps the site.
    evidence_id     INTEGER REFERENCES evidence(id) ON DELETE SET NULL,
    published_draft INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_archaeological_sites_published ON archaeological_sites (published_draft, title);
CREATE INDEX IF NOT EXISTS idx_archaeological_sites_evidence ON archaeological_sites (evidence_id);

CREATE TABLE IF NOT EXISTS site_identifiers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    site_id        INTEGER NOT NULL REFERENCES archaeological_sites(id) ON DELETE CASCADE,
    identifier_id  INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (site_id, identifier_id)
);

CREATE INDEX IF NOT EXISTS idx_site_identifiers_identifier ON site_identifiers (identifier_id);

CREATE TRIGGER IF NOT EXISTS archaeological_sites_updated_at
AFTER UPDATE ON archaeological_sites
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE archaeological_sites SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;
