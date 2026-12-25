-- Migration 120: Drop the unused published flag on the bibliography table.
--
-- Need: mla_sources.published_draft is never read or written by any code path.
-- The API still returned it with sources and linked records, so the column was
-- dead weight in every bibliography response.
--
-- Fix: drop the column. Other tables keep their own published_draft column.
--
-- Run: deploy.sh applies it once and records this filename. To test by hand:
--      node api/scripts/apply-migrations.js --db <path>

.bail on

BEGIN;

ALTER TABLE mla_sources DROP COLUMN published_draft;

COMMIT;
