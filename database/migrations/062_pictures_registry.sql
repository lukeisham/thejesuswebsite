-- Migration 062: Picture registry and thumbnail columns.
--
-- Need: uploaded pictures have no canonical list, so no page can show every
-- picture, organise it by alt, caption, credit or tags, or tell whether one
-- is still used. Blog and news thumbnails have no alt column, and essays,
-- responses and historiography have no thumbnail at all.
--
-- Fix: a pictures registry keyed by the stored main path, with its
-- derivatives, dimensions, canonical alt, caption and credit, a decorative
-- flag, normalised comma-separated tags and the content hash the upload
-- pipeline deduplicates on. The hash is indexed but not unique, because
-- existing duplicate files are reported without merging, so a unique index
-- could fail on production data; dedupe picks the earliest row for a hash.
-- Record columns and figure references keep holding paths. The thumbnail
-- and alt columns added below are nullable with no backfill: an existing
-- record simply has no thumbnail until one is set. Nothing is dropped.
--
-- Run: applied by deploy.sh with the other migrations. SQLite cannot guard
-- ADD COLUMN with IF NOT EXISTS, so only that runner may apply it: deploy.sh
-- records the filename in schema_migrations and applies each file once.
-- Every other statement below is guarded, so the registry table and its
-- indexes are safe to re-run by hand.

CREATE TABLE IF NOT EXISTS pictures (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    image_path    TEXT NOT NULL UNIQUE,
    thumb_path    TEXT,
    display_path  TEXT,
    width         INTEGER,
    height        INTEGER,
    alt           TEXT,
    caption       TEXT,
    credit        TEXT,
    is_decorative INTEGER NOT NULL DEFAULT 0 CHECK (is_decorative IN (0, 1)),
    tags          TEXT,
    content_hash  TEXT,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- The grid sorts newest or oldest first and by path, filters on the
-- metadata gaps, and the upload pipeline looks a hash up on every upload.
CREATE INDEX IF NOT EXISTS idx_pictures_created_at
    ON pictures (created_at, id);
CREATE INDEX IF NOT EXISTS idx_pictures_image_path
    ON pictures (image_path);
CREATE INDEX IF NOT EXISTS idx_pictures_content_hash
    ON pictures (content_hash, id);
CREATE INDEX IF NOT EXISTS idx_pictures_missing_alt
    ON pictures (created_at, id)
    WHERE is_decorative = 0 AND (alt IS NULL OR trim(alt) = '');
CREATE INDEX IF NOT EXISTS idx_pictures_missing_caption
    ON pictures (created_at, id)
    WHERE caption IS NULL OR trim(caption) = '';
CREATE INDEX IF NOT EXISTS idx_pictures_missing_credit
    ON pictures (created_at, id)
    WHERE credit IS NULL OR trim(credit) = '';

ALTER TABLE blog_posts ADD COLUMN blog_thumbnail_alt TEXT;
ALTER TABLE news_articles ADD COLUMN news_article_thumbnail_alt TEXT;
ALTER TABLE context_essays ADD COLUMN essay_thumbnail TEXT;
ALTER TABLE context_essays ADD COLUMN essay_thumbnail_alt TEXT;
ALTER TABLE responses ADD COLUMN response_thumbnail TEXT;
ALTER TABLE responses ADD COLUMN response_thumbnail_alt TEXT;
ALTER TABLE historiography ADD COLUMN historiography_thumbnail TEXT;
ALTER TABLE historiography ADD COLUMN historiography_thumbnail_alt TEXT;
