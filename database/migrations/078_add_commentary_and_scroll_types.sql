-- Migration 078: Name colours for commentaries and for other scrolls.
--
-- Need: a commentary, and a scroll found away from Qumran, show in the Dead Sea
-- Scroll colour, because manuscript_type has no value for either.
--
-- Fix: add 'commentary' and 'scroll' to the manuscript_type CHECK. The Qumran
-- commentaries become 'commentary' and the Nahal Hever and Wadi Murabba'at
-- scrolls become 'scroll'. Only rows still typed 'dead-sea-scroll' move.
--
-- SQLite cannot change a CHECK in place, so identifiers is rebuilt. foreign_keys
-- is off, so the drop does not cascade to the link tables. `.bail on` and the one
-- transaction mean a failed copy changes nothing. A column that the copy would
-- leave behind makes the id a text value, which fails. Re-running is safe.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/078_add_commentary_and_scroll_types.sql

.bail on

PRAGMA foreign_keys = OFF;

BEGIN;

DROP TABLE IF EXISTS identifiers_new;

CREATE TABLE identifiers_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    isbn TEXT,
    isbn_book_title TEXT,
    isbn_book_author TEXT,
    iaa_number TEXT,
    iaa_location TEXT,
    pleiades_number TEXT,
    pleiades_name TEXT,
    event_name TEXT,
    event_date TEXT,
    event_location TEXT,
    source_title TEXT,
    source_location TEXT,
    source_author TEXT,
    source_date TEXT,
    individual TEXT,
    individual_location TEXT,
    manuscript_number TEXT,
    manuscript_title TEXT,
    manuscript_location TEXT,
    -- Manuscript registry fields. Display date and start
    -- year come together, so a dated manuscript can never sort as undated;
    -- years are signed (BC negative) and never 0.
    manuscript_date_display TEXT
        CHECK (manuscript_date_display IS NULL OR trim(manuscript_date_display) <> ''),
    manuscript_date_start_year INTEGER
        CHECK (manuscript_date_start_year IS NULL
               OR (manuscript_date_start_year BETWEEN -3000 AND 2100
                   AND manuscript_date_start_year <> 0)),
    manuscript_date_end_year INTEGER
        CHECK (manuscript_date_end_year IS NULL
               OR (manuscript_date_end_year BETWEEN -3000 AND 2100
                   AND manuscript_date_end_year <> 0)),
    manuscript_description TEXT,
    manuscript_type TEXT
        CHECK (manuscript_type IS NULL OR manuscript_type IN ('codex', 'dead-sea-scroll', 'papyrus', 'commentary', 'scroll')),
    -- Normalised technical name, maintained by the models on every write;
    -- the partial unique index below makes duplicates impossible.
    manuscript_number_key TEXT,
    title TEXT,
    external_url TEXT,
    published_draft INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    CHECK ((manuscript_date_display IS NULL) = (manuscript_date_start_year IS NULL)),
    CHECK (manuscript_date_end_year IS NULL OR manuscript_date_start_year IS NOT NULL),
    CHECK (manuscript_date_end_year IS NULL
           OR manuscript_date_end_year >= manuscript_date_start_year)
);

INSERT INTO identifiers_new (
    id, isbn, isbn_book_title, isbn_book_author, iaa_number,
    iaa_location, pleiades_number, pleiades_name, event_name, event_date,
    event_location, source_title, source_location, source_author, source_date,
    individual, individual_location, manuscript_number, manuscript_title, manuscript_location,
    manuscript_date_display, manuscript_date_start_year, manuscript_date_end_year, manuscript_description, manuscript_type,
    manuscript_number_key, title, external_url, published_draft
)
SELECT
    CASE WHEN (SELECT count(*) FROM pragma_table_info('identifiers')) = 29
          AND (SELECT count(*) FROM pragma_table_info('identifiers') WHERE name IN (
            'id', 'isbn', 'isbn_book_title', 'isbn_book_author', 'iaa_number',
            'iaa_location', 'pleiades_number', 'pleiades_name', 'event_name', 'event_date',
            'event_location', 'source_title', 'source_location', 'source_author', 'source_date',
            'individual', 'individual_location', 'manuscript_number', 'manuscript_title', 'manuscript_location',
            'manuscript_date_display', 'manuscript_date_start_year', 'manuscript_date_end_year', 'manuscript_description', 'manuscript_type',
            'manuscript_number_key', 'title', 'external_url', 'published_draft'
          )) = 29
         THEN id ELSE 'unexpected column' END,
    isbn,
    isbn_book_title,
    isbn_book_author,
    iaa_number,
    iaa_location,
    pleiades_number,
    pleiades_name,
    event_name,
    event_date,
    event_location,
    source_title,
    source_location,
    source_author,
    source_date,
    individual,
    individual_location,
    manuscript_number,
    manuscript_title,
    manuscript_location,
    manuscript_date_display,
    manuscript_date_start_year,
    manuscript_date_end_year,
    manuscript_description,
    manuscript_type,
    manuscript_number_key,
    title,
    external_url,
    published_draft
FROM identifiers;

DROP TABLE identifiers;
ALTER TABLE identifiers_new RENAME TO identifiers;

CREATE INDEX IF NOT EXISTS idx_identifiers_published        ON identifiers (published_draft, id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_identifiers_manuscript_number_key
    ON identifiers (manuscript_number_key)
    WHERE manuscript_number_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_identifiers_manuscript_chronology
    ON identifiers ((manuscript_date_start_year IS NULL),
                    manuscript_date_start_year, manuscript_date_end_year, id)
    WHERE published_draft = 1
      AND (manuscript_number IS NOT NULL OR manuscript_title IS NOT NULL);

UPDATE identifiers SET manuscript_type = 'commentary'
WHERE manuscript_type = 'dead-sea-scroll' AND manuscript_number IN ('1QpHab', '4Q174', '4Q252');

UPDATE identifiers SET manuscript_type = 'scroll'
WHERE manuscript_type = 'dead-sea-scroll' AND manuscript_number IN ('5/6HevPs', 'Mur 88', 'Rahlfs 943');

COMMIT;

PRAGMA foreign_keys = ON;
