-- Need: each early writing about Jesus needs its own record and page, apart
-- from the hand-typed Internal and External Witnesses lists.
-- Fix: add witnesses, its code counter, its source, identifier and collection
-- links, and its search index.
-- Run: deploy.sh applies it once and records this filename; a new database gets
-- the same objects from database/schema.sql.

CREATE TABLE IF NOT EXISTS witnesses (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    -- Fixed after creation: the code's prefix states it.
    witness_type      TEXT NOT NULL CHECK (witness_type IN ('internal', 'external')),
    -- IW-001 or EW-001. api/models/witness.model.js takes it from witness_counters.
    witness_code      TEXT UNIQUE NOT NULL,
    slug              TEXT UNIQUE NOT NULL,
    title             TEXT NOT NULL,
    description       TEXT,
    description_plain TEXT,
    author            TEXT,
    -- Signed years, negative for BC. date_label is what readers see.
    date_from         INTEGER,
    date_to           INTEGER,
    date_label        TEXT,
    original_language TEXT,
    reference         TEXT,
    source_url        TEXT,
    image             TEXT,
    image_alt         TEXT,
    published_draft   INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    CHECK (date_from IS NULL OR date_to IS NULL OR date_to >= date_from)
);

CREATE INDEX IF NOT EXISTS idx_witnesses_list ON witnesses (witness_type, published_draft, date_from, title);

-- A counter, not MAX(), so the code of a deleted witness is never given again.
CREATE TABLE IF NOT EXISTS witness_counters (
    witness_type TEXT PRIMARY KEY CHECK (witness_type IN ('internal', 'external')),
    last_number  INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO witness_counters (witness_type, last_number) VALUES
    ('internal', 0),
    ('external', 0);

CREATE TABLE IF NOT EXISTS witness_mla_sources (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    witness_id     INTEGER NOT NULL REFERENCES witnesses(id) ON DELETE CASCADE,
    mla_source_id  INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (witness_id, mla_source_id)
);
CREATE INDEX IF NOT EXISTS idx_witness_mla_sources_source ON witness_mla_sources (mla_source_id);

CREATE TABLE IF NOT EXISTS witness_identifiers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    witness_id     INTEGER NOT NULL REFERENCES witnesses(id) ON DELETE CASCADE,
    identifier_id  INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (witness_id, identifier_id)
);
CREATE INDEX IF NOT EXISTS idx_witness_identifiers_identifier ON witness_identifiers (identifier_id);

CREATE TABLE IF NOT EXISTS collection_witnesses (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    witness_id    INTEGER NOT NULL REFERENCES witnesses(id) ON DELETE CASCADE,
    sort_order    INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (collection_id, witness_id)
);
CREATE INDEX IF NOT EXISTS idx_collection_witnesses_witness ON collection_witnesses (witness_id);

CREATE TRIGGER IF NOT EXISTS witnesses_updated_at
AFTER UPDATE ON witnesses
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE witnesses SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE VIRTUAL TABLE IF NOT EXISTS witnesses_fts USING fts5(
    title, description_plain, author,
    content='witnesses', content_rowid='id'
);
CREATE TRIGGER IF NOT EXISTS witnesses_fts_ai AFTER INSERT ON witnesses BEGIN
    INSERT INTO witnesses_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;
CREATE TRIGGER IF NOT EXISTS witnesses_fts_ad AFTER DELETE ON witnesses BEGIN
    INSERT INTO witnesses_fts(witnesses_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
END;

CREATE TRIGGER IF NOT EXISTS witnesses_fts_au AFTER UPDATE ON witnesses
WHEN NEW.title IS NOT OLD.title
   OR NEW.description_plain IS NOT OLD.description_plain
   OR NEW.author IS NOT OLD.author
BEGIN
    INSERT INTO witnesses_fts(witnesses_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
    INSERT INTO witnesses_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;
