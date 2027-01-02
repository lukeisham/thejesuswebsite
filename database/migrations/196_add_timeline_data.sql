-- Migration 196: Add timeline-data records.
--
-- Need: a document, artefact or witness that bears on the dating of Jesus needs
-- a permanent number and address before it can be promoted to a witness.
--
-- Fix: a record table with its own TD counter, source and identifier links,
-- search index and triggers. The counter is its own table, so that no table
-- with live rows is rebuilt.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

-- A counter, not MAX(), so the code of a deleted record is never given again.
CREATE TABLE IF NOT EXISTS timeline_data_counters (
    record_type TEXT PRIMARY KEY CHECK (record_type = 'timeline-data'),
    last_number INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO timeline_data_counters (record_type, last_number) VALUES ('timeline-data', 0);

CREATE TABLE IF NOT EXISTS timeline_data (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    -- TD-001. Taken from timeline_data_counters, and never changed.
    td_code           TEXT UNIQUE NOT NULL,
    slug              TEXT UNIQUE NOT NULL,
    title             TEXT NOT NULL,
    description       TEXT,
    description_plain TEXT,
    author            TEXT,
    -- date_from and date_to date the item itself. Signed years, negative for BC.
    date_from         INTEGER,
    date_to           INTEGER,
    date_label        TEXT,
    original_language TEXT,
    reference         TEXT,
    source_url        TEXT,
    original_url      TEXT,
    original_holder   TEXT,
    original_kind     TEXT NOT NULL DEFAULT 'earliest-copy' CHECK (original_kind IN ('earliest-copy', 'original')),
    -- The years that the item supports.
    year_from         INTEGER,
    year_to           INTEGER,
    -- Records with one fact_key are one fact; a blank one is a fact of its own.
    fact_key          TEXT,
    weight            INTEGER NOT NULL DEFAULT 1 CHECK (weight > 0),
    note              TEXT,
    -- Set by promotion only (api/models/timeline-data.model.js).
    witness_id        INTEGER REFERENCES witnesses(id) ON DELETE SET NULL,
    published_draft   INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    CHECK (date_from IS NULL OR date_to IS NULL OR date_to >= date_from),
    CHECK (year_from IS NULL OR year_to IS NULL OR year_to >= year_from)
);
CREATE INDEX IF NOT EXISTS idx_timeline_data_list ON timeline_data (published_draft, date_from, title);
CREATE INDEX IF NOT EXISTS idx_timeline_data_fact ON timeline_data (fact_key);
CREATE INDEX IF NOT EXISTS idx_timeline_data_witness ON timeline_data (witness_id);

CREATE TABLE IF NOT EXISTS timeline_data_mla_sources (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    timeline_data_id INTEGER NOT NULL REFERENCES timeline_data(id) ON DELETE CASCADE,
    mla_source_id    INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order   INTEGER,
    UNIQUE (timeline_data_id, mla_source_id)
);
CREATE INDEX IF NOT EXISTS idx_timeline_data_mla_sources_source ON timeline_data_mla_sources (mla_source_id);

CREATE TABLE IF NOT EXISTS timeline_data_identifiers (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    timeline_data_id INTEGER NOT NULL REFERENCES timeline_data(id) ON DELETE CASCADE,
    identifier_id    INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order   INTEGER,
    UNIQUE (timeline_data_id, identifier_id)
);
CREATE INDEX IF NOT EXISTS idx_timeline_data_identifiers_identifier ON timeline_data_identifiers (identifier_id);

CREATE TRIGGER IF NOT EXISTS timeline_data_updated_at
AFTER UPDATE ON timeline_data
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE timeline_data SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE VIRTUAL TABLE IF NOT EXISTS timeline_data_fts USING fts5(
    title, description_plain, author,
    content='timeline_data', content_rowid='id'
);
CREATE TRIGGER IF NOT EXISTS timeline_data_fts_ai AFTER INSERT ON timeline_data BEGIN
    INSERT INTO timeline_data_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;
CREATE TRIGGER IF NOT EXISTS timeline_data_fts_ad AFTER DELETE ON timeline_data BEGIN
    INSERT INTO timeline_data_fts(timeline_data_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
END;
CREATE TRIGGER IF NOT EXISTS timeline_data_fts_au AFTER UPDATE ON timeline_data
WHEN NEW.title IS NOT OLD.title
   OR NEW.description_plain IS NOT OLD.description_plain
   OR NEW.author IS NOT OLD.author
BEGIN
    INSERT INTO timeline_data_fts(timeline_data_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
    INSERT INTO timeline_data_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;

CREATE TRIGGER IF NOT EXISTS trg_timeline_data_slug_redirect
AFTER UPDATE OF slug ON timeline_data
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('timeline_data', OLD.slug, OLD.id);
END;
