-- Migration 156: Give wikipedia_articles.created_at its default.
--
-- Need: an upgraded database has no default on this column, because 027 added
-- it with ALTER TABLE, and SQLite cannot add a CURRENT_TIMESTAMP default that
-- way. The scoring import does not name the column
-- (api/scripts/import-wikipedia-scoring.js), so its new rows hold NULL.
--
-- Fix: rebuild the table as database/schema.sql defines it. Rows keep their
-- ids, so wikipedia_article_signals still points to them, and the AUTOINCREMENT
-- counter is carried over, so a deleted id is not used again. A stored NULL
-- stays NULL, because the upload date of that row is not known.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

-- With foreign keys on, DROP TABLE deletes every signal row.
PRAGMA foreign_keys = OFF;

DROP TABLE IF EXISTS wikipedia_articles_new;

CREATE TABLE wikipedia_articles_new (
    id                                     INTEGER PRIMARY KEY AUTOINCREMENT,
    slug                                   TEXT UNIQUE NOT NULL,
    wikipedia_article_title                TEXT,
    wikipedia_article_url                  TEXT,
    wikipedia_import_url                   TEXT,
    wikipedia_article_latest_revision_date TEXT,
    wikipedia_article_rank_number          INTEGER,
    wikipedia_rank_pluses                  INTEGER,
    wikipedia_rank_minuses                 INTEGER,
    published_draft                        INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    metadata_keywords                      TEXT,
    created_at                             DATETIME DEFAULT CURRENT_TIMESTAMP,
    scored_at                              DATETIME
);

INSERT INTO wikipedia_articles_new (
    id, slug, wikipedia_article_title, wikipedia_article_url, wikipedia_import_url,
    wikipedia_article_latest_revision_date, wikipedia_article_rank_number,
    wikipedia_rank_pluses, wikipedia_rank_minuses, published_draft,
    metadata_keywords, created_at, scored_at
)
SELECT
    id, slug, wikipedia_article_title, wikipedia_article_url, wikipedia_import_url,
    wikipedia_article_latest_revision_date, wikipedia_article_rank_number,
    wikipedia_rank_pluses, wikipedia_rank_minuses, published_draft,
    metadata_keywords, created_at, scored_at
FROM wikipedia_articles;

DELETE FROM sqlite_sequence WHERE name = 'wikipedia_articles_new';
INSERT INTO sqlite_sequence (name, seq)
SELECT 'wikipedia_articles_new', seq FROM sqlite_sequence WHERE name = 'wikipedia_articles';

DROP TABLE wikipedia_articles;
ALTER TABLE wikipedia_articles_new RENAME TO wikipedia_articles;

CREATE INDEX IF NOT EXISTS idx_wikipedia_articles_published
    ON wikipedia_articles (published_draft, wikipedia_article_rank_number);
CREATE INDEX IF NOT EXISTS idx_wikipedia_rank ON wikipedia_articles (wikipedia_article_rank_number);
CREATE INDEX IF NOT EXISTS idx_wikipedia_articles_import_url ON wikipedia_articles (wikipedia_import_url);
