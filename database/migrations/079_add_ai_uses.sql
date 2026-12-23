-- Need: each evidence record, essay, response and blog post declares its own AI use.
-- Fix: add ai_uses, a comma-separated list of the keys in api/lib/ai-uses.js.
-- NULL means no declaration is shown. Evidence rows, old and new, start with
-- every use except brainstorming; "The Logos" (John 1:1-2) has search and
-- spelling only. Other types start with no declaration.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the columns from database/schema.sql.

.bail on

BEGIN;

ALTER TABLE evidence ADD COLUMN ai_uses TEXT DEFAULT 'search,spelling,analysis,generation';
ALTER TABLE context_essays ADD COLUMN ai_uses TEXT;
ALTER TABLE responses ADD COLUMN ai_uses TEXT;
ALTER TABLE blog_posts ADD COLUMN ai_uses TEXT;

UPDATE evidence SET ai_uses = 'search,spelling' WHERE slug = 'the-logos';

COMMIT;
