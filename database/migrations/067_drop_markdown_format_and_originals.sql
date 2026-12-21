-- Migration 067: Drop the body format markers and the retained
-- pre-conversion originals.
--
-- Need: every stored body is a rich-text document, so the
-- `<field>_format` marker beside each body no longer distinguishes
-- anything, and the markdown retained in rich_text_originals for the
-- conversion is no longer needed. Keeping either invites a reader to
-- branch on a format that cannot occur.
--
-- Fix: drop rich_text_originals and the eight format columns —
-- context_essays.essay_content_format, responses.response_content_format,
-- historiography.essay_content_format, blog_posts.blog_content_format,
-- challenges.challenge_body_format, challenges.challenge_summary_format,
-- evidence.description_format and collections.description_format.
-- Nothing else is dropped: every body column and every `<field>_plain`
-- shadow stays, and no index, trigger or full-text index names a format
-- column, so none needs rebuilding.
--
-- This drop is destructive and cannot be undone from the database
-- itself: Luke must take a database backup before deploying it.
--
-- Run: applied by deploy.sh with the other migrations. SQLite cannot
-- guard DROP COLUMN with IF EXISTS, so only that runner may apply it:
-- deploy.sh records the filename in schema_migrations and applies each
-- file once, and a fresh database built from schema.sql is marked
-- already-applied without running it. The table drop below is guarded,
-- so it is safe to re-run by hand; the column drops are not.

DROP TABLE IF EXISTS rich_text_originals;

ALTER TABLE context_essays DROP COLUMN essay_content_format;
ALTER TABLE responses DROP COLUMN response_content_format;
ALTER TABLE historiography DROP COLUMN essay_content_format;
ALTER TABLE blog_posts DROP COLUMN blog_content_format;
ALTER TABLE challenges DROP COLUMN challenge_body_format;
ALTER TABLE challenges DROP COLUMN challenge_summary_format;
ALTER TABLE evidence DROP COLUMN description_format;
ALTER TABLE collections DROP COLUMN description_format;
