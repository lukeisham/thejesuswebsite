-- Need: essays and blog posts declare the same AI uses as evidence records.
-- Fix: fill each empty ai_uses. The *_updated_at trigger would stamp the public
-- "Edited" date with today, so each date is saved first and put back.
-- Run: deploy.sh applies numbered migrations and records this filename. New
-- rows get the value from DEFAULT_AI_USES in api/lib/ai-uses.js.

.bail on

BEGIN;

CREATE TEMP TABLE context_essays_dates AS SELECT id, updated_at FROM context_essays WHERE ai_uses IS NULL;
UPDATE context_essays SET ai_uses = 'search,spelling,analysis,generation' WHERE ai_uses IS NULL;
UPDATE context_essays SET updated_at = (SELECT updated_at FROM context_essays_dates d WHERE d.id = context_essays.id)
WHERE id IN (SELECT id FROM context_essays_dates);
DROP TABLE context_essays_dates;

CREATE TEMP TABLE blog_posts_dates AS SELECT id, updated_at FROM blog_posts WHERE ai_uses IS NULL;
UPDATE blog_posts SET ai_uses = 'search,spelling,analysis,generation' WHERE ai_uses IS NULL;
UPDATE blog_posts SET updated_at = (SELECT updated_at FROM blog_posts_dates d WHERE d.id = blog_posts.id)
WHERE id IN (SELECT id FROM blog_posts_dates);
DROP TABLE blog_posts_dates;

COMMIT;
