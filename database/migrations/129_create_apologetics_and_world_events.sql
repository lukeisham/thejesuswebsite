-- Need: apologetic works and world events need their own records and pages,
-- as witnesses have, with an ISBN that no two apologetic records share.
-- Fix: add both tables, their code counter, their source, identifier and
-- collection links, and their search indexes. No stored row changes.
-- Run: deploy.sh applies it once and records this filename; a new database gets
-- the same objects from database/schema.sql.

-- A counter, not MAX(), so the code of a deleted record is never given again.
CREATE TABLE IF NOT EXISTS record_counters (
    record_type TEXT PRIMARY KEY CHECK (record_type IN ('apologetics', 'world-events')),
    last_number INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO record_counters (record_type, last_number) VALUES
    ('apologetics', 0),
    ('world-events', 0);

CREATE TABLE IF NOT EXISTS apologetics (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    -- AP-001. Taken from record_counters, and never changed.
    code              TEXT UNIQUE NOT NULL,
    slug              TEXT UNIQUE NOT NULL,
    title             TEXT NOT NULL,
    description       TEXT,
    description_plain TEXT,
    author            TEXT,
    -- isbn is what the admin typed. isbn_key is its 13-digit form
    -- (api/lib/isbn.js), so one book cannot be recorded twice as ISBN-10 and ISBN-13.
    isbn              TEXT,
    isbn_key          TEXT,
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

CREATE INDEX IF NOT EXISTS idx_apologetics_list ON apologetics (published_draft, date_from, title);
CREATE UNIQUE INDEX IF NOT EXISTS idx_apologetics_isbn ON apologetics (isbn_key) WHERE isbn_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS apologetic_mla_sources (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    apologetic_id  INTEGER NOT NULL REFERENCES apologetics(id) ON DELETE CASCADE,
    mla_source_id  INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (apologetic_id, mla_source_id)
);
CREATE INDEX IF NOT EXISTS idx_apologetic_mla_sources_source ON apologetic_mla_sources (mla_source_id);

CREATE TABLE IF NOT EXISTS apologetic_identifiers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    apologetic_id  INTEGER NOT NULL REFERENCES apologetics(id) ON DELETE CASCADE,
    identifier_id  INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (apologetic_id, identifier_id)
);
CREATE INDEX IF NOT EXISTS idx_apologetic_identifiers_identifier ON apologetic_identifiers (identifier_id);

CREATE TABLE IF NOT EXISTS collection_apologetics (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    apologetic_id INTEGER NOT NULL REFERENCES apologetics(id) ON DELETE CASCADE,
    sort_order    INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (collection_id, apologetic_id)
);
CREATE INDEX IF NOT EXISTS idx_collection_apologetics_apologetic ON collection_apologetics (apologetic_id);

CREATE TRIGGER IF NOT EXISTS apologetics_updated_at
AFTER UPDATE ON apologetics
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE apologetics SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE VIRTUAL TABLE IF NOT EXISTS apologetics_fts USING fts5(
    title, description_plain, author,
    content='apologetics', content_rowid='id'
);
CREATE TRIGGER IF NOT EXISTS apologetics_fts_ai AFTER INSERT ON apologetics BEGIN
    INSERT INTO apologetics_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;
CREATE TRIGGER IF NOT EXISTS apologetics_fts_ad AFTER DELETE ON apologetics BEGIN
    INSERT INTO apologetics_fts(apologetics_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
END;

CREATE TRIGGER IF NOT EXISTS apologetics_fts_au AFTER UPDATE ON apologetics
WHEN NEW.title IS NOT OLD.title
   OR NEW.description_plain IS NOT OLD.description_plain
   OR NEW.author IS NOT OLD.author
BEGIN
    INSERT INTO apologetics_fts(apologetics_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
    INSERT INTO apologetics_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;

CREATE TABLE IF NOT EXISTS world_events (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    -- WE-001. Taken from record_counters, and never changed.
    code              TEXT UNIQUE NOT NULL,
    slug              TEXT UNIQUE NOT NULL,
    title             TEXT NOT NULL,
    description       TEXT,
    description_plain TEXT,
    location          TEXT,
    -- Signed years, negative for BC. date_label is what readers see.
    date_from         INTEGER,
    date_to           INTEGER,
    date_label        TEXT,
    reference         TEXT,
    source_url        TEXT,
    image             TEXT,
    image_alt         TEXT,
    published_draft   INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    CHECK (date_from IS NULL OR date_to IS NULL OR date_to >= date_from)
);

CREATE INDEX IF NOT EXISTS idx_world_events_list ON world_events (published_draft, date_from, title);

CREATE TABLE IF NOT EXISTS world_event_mla_sources (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    world_event_id  INTEGER NOT NULL REFERENCES world_events(id) ON DELETE CASCADE,
    mla_source_id  INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (world_event_id, mla_source_id)
);
CREATE INDEX IF NOT EXISTS idx_world_event_mla_sources_source ON world_event_mla_sources (mla_source_id);

CREATE TABLE IF NOT EXISTS world_event_identifiers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    world_event_id  INTEGER NOT NULL REFERENCES world_events(id) ON DELETE CASCADE,
    identifier_id  INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (world_event_id, identifier_id)
);
CREATE INDEX IF NOT EXISTS idx_world_event_identifiers_identifier ON world_event_identifiers (identifier_id);

CREATE TABLE IF NOT EXISTS collection_world_events (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    world_event_id INTEGER NOT NULL REFERENCES world_events(id) ON DELETE CASCADE,
    sort_order    INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (collection_id, world_event_id)
);
CREATE INDEX IF NOT EXISTS idx_collection_world_events_world_event ON collection_world_events (world_event_id);

CREATE TRIGGER IF NOT EXISTS world_events_updated_at
AFTER UPDATE ON world_events
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE world_events SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE VIRTUAL TABLE IF NOT EXISTS world_events_fts USING fts5(
    title, description_plain, location,
    content='world_events', content_rowid='id'
);
CREATE TRIGGER IF NOT EXISTS world_events_fts_ai AFTER INSERT ON world_events BEGIN
    INSERT INTO world_events_fts(rowid, title, description_plain, location)
    VALUES (new.id, new.title, new.description_plain, new.location);
END;
CREATE TRIGGER IF NOT EXISTS world_events_fts_ad AFTER DELETE ON world_events BEGIN
    INSERT INTO world_events_fts(world_events_fts, rowid, title, description_plain, location)
    VALUES ('delete', old.id, old.title, old.description_plain, old.location);
END;

CREATE TRIGGER IF NOT EXISTS world_events_fts_au AFTER UPDATE ON world_events
WHEN NEW.title IS NOT OLD.title
   OR NEW.description_plain IS NOT OLD.description_plain
   OR NEW.location IS NOT OLD.location
BEGIN
    INSERT INTO world_events_fts(world_events_fts, rowid, title, description_plain, location)
    VALUES ('delete', old.id, old.title, old.description_plain, old.location);
    INSERT INTO world_events_fts(rowid, title, description_plain, location)
    VALUES (new.id, new.title, new.description_plain, new.location);
END;
