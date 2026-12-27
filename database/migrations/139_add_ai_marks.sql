-- Need: a page must show which of its pictures and fixed parts had AI help.
-- Fix: add pictures.ai_uses (keys of api/lib/ai-uses.js, comma-separated) and
-- ai_parts (JSON text, for example {"sources":["search"]}) on each record type
-- that declares AI use. Marks on body text live inside the body documents.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the columns from database/schema.sql.

.bail on

BEGIN;

ALTER TABLE pictures ADD COLUMN ai_uses TEXT;
ALTER TABLE evidence ADD COLUMN ai_parts TEXT;
ALTER TABLE context_essays ADD COLUMN ai_parts TEXT;
ALTER TABLE responses ADD COLUMN ai_parts TEXT;
ALTER TABLE blog_posts ADD COLUMN ai_parts TEXT;

COMMIT;
