-- Need: a site record has no place for the website of the site.
-- Fix: one nullable column. SQLite has no ADD COLUMN IF NOT EXISTS, so
-- schema_migrations is what stops a second run.
-- Run: deploy.sh applies it once and records this filename.

ALTER TABLE archaeological_sites ADD COLUMN website_url TEXT;
