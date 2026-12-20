-- Migration 059: Manuscript registry fields and webpage links.
--
-- Need: the Manuscripts page is derived from manuscript identifiers, ordered
-- by date, and each entry can carry more than one webpage. Identifiers had
-- no date, no description and only one external_url.
--
-- Fix: date, description and a normalised technical-name key on identifiers,
-- an identifier_links table for labelled webpages, and indexes for the
-- duplicate check and the chronological order. Each manuscript's existing
-- http(s) external_url is copied in as a link labelled Webpage; the column
-- itself stays for non-manuscript identifiers. Nothing is dropped.
--
-- Run: applied by deploy.sh with the other migrations. SQLite cannot guard
-- ADD COLUMN with IF NOT EXISTS, so only that runner may apply it: deploy.sh
-- records the filename in schema_migrations and applies each file once.

ALTER TABLE identifiers ADD COLUMN manuscript_date_display TEXT
    CHECK (manuscript_date_display IS NULL OR trim(manuscript_date_display) <> '');
ALTER TABLE identifiers ADD COLUMN manuscript_date_start_year INTEGER
    CHECK (manuscript_date_start_year IS NULL
           OR (manuscript_date_start_year BETWEEN -3000 AND 2100
               AND manuscript_date_start_year <> 0));
ALTER TABLE identifiers ADD COLUMN manuscript_date_end_year INTEGER
    CHECK (manuscript_date_end_year IS NULL
           OR (manuscript_date_end_year BETWEEN -3000 AND 2100
               AND manuscript_date_end_year <> 0));
ALTER TABLE identifiers ADD COLUMN manuscript_description TEXT;
ALTER TABLE identifiers ADD COLUMN manuscript_number_key TEXT;

-- Display date and start year come together, so a dated manuscript can
-- never sort as undated; an end year needs a start year and follows it.
-- SQLite cannot add a table CHECK with ALTER TABLE, so these three rules
-- are triggers here and CHECKs in database/schema.sql.
CREATE TRIGGER IF NOT EXISTS identifiers_manuscript_date_insert
BEFORE INSERT ON identifiers
WHEN (NEW.manuscript_date_display IS NULL) <> (NEW.manuscript_date_start_year IS NULL)
   OR (NEW.manuscript_date_end_year IS NOT NULL AND NEW.manuscript_date_start_year IS NULL)
   OR NEW.manuscript_date_end_year < NEW.manuscript_date_start_year
BEGIN
    SELECT RAISE(ABORT, 'manuscript date display and start year come together, end follows start');
END;

CREATE TRIGGER IF NOT EXISTS identifiers_manuscript_date_update
BEFORE UPDATE ON identifiers
WHEN (NEW.manuscript_date_display IS NULL) <> (NEW.manuscript_date_start_year IS NULL)
   OR (NEW.manuscript_date_end_year IS NOT NULL AND NEW.manuscript_date_start_year IS NULL)
   OR NEW.manuscript_date_end_year < NEW.manuscript_date_start_year
BEGIN
    SELECT RAISE(ABORT, 'manuscript date display and start year come together, end follows start');
END;

-- Backfill the normalised key for manuscripts that already exist. SQL
-- lower() folds ASCII only, so the audit script also reports any key that
-- differs from the full normalisation in api/models/manuscripts.model.js.
UPDATE identifiers
SET manuscript_number_key =
    replace(replace(replace(lower(trim(manuscript_number)), '  ', ' '), '  ', ' '), 'ς', 'σ')
WHERE manuscript_number IS NOT NULL AND trim(manuscript_number) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_identifiers_manuscript_number_key
    ON identifiers (manuscript_number_key)
    WHERE manuscript_number_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS identifier_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    identifier_id INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    url TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(identifier_id, url)
);

CREATE INDEX IF NOT EXISTS idx_identifier_links_identifier_sort
    ON identifier_links (identifier_id, sort_order, id);

-- Chronological order for published manuscripts: undated last, then start
-- year, end year, id. The name tie-break between end year and id is a
-- small-table sort, not part of this index.
CREATE INDEX IF NOT EXISTS idx_identifiers_manuscript_chronology
    ON identifiers ((manuscript_date_start_year IS NULL),
                    manuscript_date_start_year, manuscript_date_end_year, id)
    WHERE published_draft = 1
      AND (manuscript_number IS NOT NULL OR manuscript_title IS NOT NULL);

-- Copy each manuscript's existing webpage in as its first link. Only
-- http(s) URLs are imported; the audit script lists any skipped URL.
-- INSERT OR IGNORE with the UNIQUE(identifier_id, url) makes a re-run of
-- this statement add nothing.
INSERT OR IGNORE INTO identifier_links (identifier_id, label, url, sort_order)
SELECT id, 'Webpage', trim(external_url), 0
FROM identifiers
WHERE (manuscript_number IS NOT NULL OR manuscript_title IS NOT NULL)
  AND external_url IS NOT NULL
  AND (lower(trim(external_url)) LIKE 'http://%'
       OR lower(trim(external_url)) LIKE 'https://%');
