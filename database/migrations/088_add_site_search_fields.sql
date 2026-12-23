-- Need: the public Sites list is searched by country, period and finds, and
-- shows where each site is. A site record stores none of these.
-- Fix: add the four columns. periods and find_types hold comma-joined values
-- that api/models/site.model.js lists.
-- Run: deploy.sh applies it once and records this filename; fresh databases
-- receive the columns from database/schema.sql.

ALTER TABLE archaeological_sites ADD COLUMN location TEXT;
ALTER TABLE archaeological_sites ADD COLUMN country TEXT;
ALTER TABLE archaeological_sites ADD COLUMN periods TEXT;
ALTER TABLE archaeological_sites ADD COLUMN find_types TEXT;
