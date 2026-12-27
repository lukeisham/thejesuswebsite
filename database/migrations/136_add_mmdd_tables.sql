-- Need: the Mobile Multi Dimensional Diagram (MMDD) needs a place and links for
-- each evidence record.
-- Fix: add mmdd_nodes and mmdd_links. They are apart from evidence, so that no
-- public read of a record can carry them.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the same tables from database/schema.sql.

CREATE TABLE IF NOT EXISTS mmdd_nodes (
    evidence_id INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    subfield    TEXT NOT NULL CHECK (subfield <> '' AND subfield NOT GLOB '*[^a-z0-9-]*'),
    x           INTEGER NOT NULL CHECK (typeof(x) = 'integer'),
    y           INTEGER NOT NULL CHECK (typeof(y) = 'integer'),
    z           INTEGER NOT NULL CHECK (typeof(z) = 'integer'),
    PRIMARY KEY (evidence_id, subfield),
    UNIQUE (subfield, x, y, z)
);

CREATE TABLE IF NOT EXISTS mmdd_links (
    source_id         INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    target_id         INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    relationship_type TEXT NOT NULL CHECK (relationship_type IN ('supports', 'leads_to', 'related')),
    PRIMARY KEY (source_id, target_id),
    CHECK (source_id <> target_id)
);

CREATE INDEX IF NOT EXISTS idx_mmdd_links_target ON mmdd_links (target_id);
