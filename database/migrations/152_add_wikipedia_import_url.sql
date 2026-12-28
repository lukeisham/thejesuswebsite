-- Migration 152: Stable import key for Wikipedia articles.
--
-- Need: an admin who edited a published article's URL made the next scoring import
-- insert a new row for the old URL, and purgeAbsent deleted the edited row. The
-- import matched on wikipedia_article_url, which the admin can change (issue 772).
--
-- Fix: wikipedia_import_url, the URL the import matched on. The import sets it on
-- insert and fills it for legacy rows. This backfill copies wikipedia_article_url
-- into it for existing rows. A row whose URL the admin had already edited gets the
-- edited URL, so its original URL cannot be recovered here. The admin model never
-- writes this column.
--
-- Run: applied by deploy.sh with the other migrations. SQLite cannot guard
-- ADD COLUMN with IF NOT EXISTS, so only that runner may apply it: deploy.sh
-- records the filename in schema_migrations and applies each file once.

ALTER TABLE wikipedia_articles ADD COLUMN wikipedia_import_url TEXT;

UPDATE wikipedia_articles
SET wikipedia_import_url = wikipedia_article_url
WHERE wikipedia_import_url IS NULL;

CREATE INDEX IF NOT EXISTS idx_wikipedia_articles_import_url ON wikipedia_articles (wikipedia_import_url);
