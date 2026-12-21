-- Need: the Places list shows one name for each place, so it cannot show the
-- name that the Bible uses beside the popular or modern name.
-- Fix: add resources.biblical_name. Rows start empty; the admin Places editor
-- fills them.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the column from database/schema.sql.

ALTER TABLE resources ADD COLUMN biblical_name TEXT;
